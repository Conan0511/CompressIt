import type { CloudWorkerHealth, FpsBoostMode } from './types';

export const CLOUD_WORKER_STORAGE_KEY = 'compressit_cloud_worker_url';
export const COLAB_NOTEBOOK_URL =
  'https://colab.research.google.com/github/Conan0511/CompressIt/blob/main/colab/CompressIt_GPU_Worker.ipynb';

const DEFAULT_CHUNK_SIZE = 8 * 1024 * 1024; // 8 MiB chunks (fast & well under Cloudflare 100 MB cap)
const DEFAULT_UPLOAD_CONCURRENCY = 3;
const MAX_CHUNK_RETRIES = 3;
const MAX_POLL_ERRORS = 6;

export function getTunnelHeaders(url: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (/pinggy\.(link|io|online)/i.test(url)) {
    headers['X-Pinggy-No-Screen'] = '1';
  }
  if (/ngrok/i.test(url)) {
    headers['ngrok-skip-browser-warning'] = '1';
  }
  return headers;
}

export function normalizeWorkerUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // If user accidentally pasted extra text around the URL, extract the URL token
  const urlMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  let candidate = (urlMatch ? urlMatch[0] : trimmed).replace(/\/+$/, '');
  candidate = candidate.replace(/\/health$/i, '').replace(/\/+$/, '');
  if (!candidate) return '';
  if (/^https?:\/\//i.test(candidate)) return candidate;
  return `https://${candidate}`;
}

export function getSavedCloudWorkerUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env?.VITE_CLOUD_WORKER_URL === 'string'
      ? import.meta.env.VITE_CLOUD_WORKER_URL
      : '';

  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(CLOUD_WORKER_STORAGE_KEY);
      if (stored && stored.trim()) return normalizeWorkerUrl(stored);
    } catch {
      // ignore storage errors
    }
  }
  return normalizeWorkerUrl(envUrl);
}

export function saveCloudWorkerUrl(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = normalizeWorkerUrl(url);
    if (clean) {
      window.localStorage.setItem(CLOUD_WORKER_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(CLOUD_WORKER_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export async function checkCloudWorkerHealth(rawUrl: string): Promise<CloudWorkerHealth> {
  const url = normalizeWorkerUrl(rawUrl);
  if (!url) {
    return {
      ok: false,
      url: '',
      gpu: false,
      gpuName: 'None',
      nvenc: false,
      rife: false,
      maxUploadMb: 400,
      latencyMs: 0,
      error: 'Enter a Cloud Worker URL first.',
    };
  }

  const started = performance.now();
  const maxAttempts = 3;
  let lastErr: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(`${url}/health`, {
        method: 'GET',
        mode: 'cors',
        cache: 'no-store',
        headers: getTunnelHeaders(url),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`Worker responded with HTTP ${res.status}`);
      }

      const data = (await res.json()) as Partial<CloudWorkerHealth> & { status?: string };
      if (data.status !== 'ok') {
        throw new Error('Endpoint did not return a valid CompressIt /health response.');
      }

      const rawTier = data.nvencTier;
      const nvencTier =
        rawTier === 'hq' || rawTier === 'hq-compat' || rawTier === 'standard' || rawTier === 'none'
          ? rawTier
          : data.nvenc
            ? 'standard'
            : 'none';

      return {
        ok: true,
        url,
        gpu: Boolean(data.gpu),
        gpuName: data.gpuName || (data.gpu ? 'Cloud GPU' : 'Cloud CPU'),
        nvenc: Boolean(data.nvenc),
        nvencTier,
        rife: Boolean(data.rife),
        maxUploadMb: typeof data.maxUploadMb === 'number' ? data.maxUploadMb : 400,
        latencyMs: Math.round(performance.now() - started),
      };
    } catch (err) {
      lastErr = err;
      const isNetworkErr = err instanceof TypeError;
      if (isNetworkErr && attempt < maxAttempts) {
        await sleep(1400 * attempt);
        continue;
      }
      break;
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  const message =
    lastErr instanceof DOMException && lastErr.name === 'AbortError'
      ? 'Timed out connecting to worker (check that your Colab cell is running).'
      : lastErr instanceof TypeError
        ? `Failed to fetch ${url}/health. If Colab just started, wait ~5s and try again — or open ${url}/health in a new tab to verify the tunnel is live (and not blocked by DNS/ad-blocker).`
        : lastErr instanceof Error
          ? lastErr.message
          : 'Could not reach Cloud Worker URL.';

  return {
    ok: false,
    url,
    gpu: false,
    gpuName: 'Offline',
    nvenc: false,
    rife: false,
    maxUploadMb: 400,
    latencyMs: Math.round(performance.now() - started),
    error: message,
  };
}

export interface CloudEncodeParams {
  workerUrl: string;
  file: Blob;
  filename: string;
  duration: number;
  targetWidth: number;
  targetHeight: number;
  downscale: boolean;
  fpsCap: 'source' | '60' | '30';
  fpsBoost: FpsBoostMode;
  sourceFps: number | null;
  mode: 'ultra-crf' | 'compat-crf' | 'vbv-7m' | 'target-bitrate';
  targetVideoBitrateBps: number;
  audioBitrateKbps: number;
  hasAudio: boolean;
  canCopyAudio: boolean;
  enhanceQuality: boolean;
  tonemapHdr: boolean;
  isHdrSource: boolean;
  colorPrimaries: string | null;
  signal?: AbortSignal;
  onStatus?: (msg: string, detail?: string) => void;
  onProgress?: (fraction: number) => void;
}

export interface CloudEncodeResult {
  blob: Blob;
  engineHeader: string;
  codecHeader: string;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Cloud render cancelled.', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Cloud render cancelled.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function uploadChunkWithRetry(
  url: string,
  chunk: Blob,
  offset: number,
  signal?: AbortSignal,
): Promise<void> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Cloud render cancelled.', 'AbortError');
    }
    try {
      const res = await fetch(url, {
        method: 'PUT',
        mode: 'cors',
        headers: {
          ...getTunnelHeaders(url),
          'Content-Type': 'application/octet-stream',
          'X-Upload-Offset': String(offset),
        },
        body: chunk,
        signal,
      });
      if (!res.ok) {
        let msg = `Chunk upload failed (HTTP ${res.status})`;
        try {
          const data = (await res.json()) as { detail?: string };
          if (data.detail) msg = data.detail;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      lastError = err instanceof Error ? err : new Error('Network error during chunk upload');
      if (attempt < MAX_CHUNK_RETRIES) {
        await sleep(900 * attempt, signal);
      }
    }
  }

  throw (
    lastError ??
    new Error('Upload failed after retries. Check your internet connection and Colab session.')
  );
}

function downloadBlobWithProgress(
  url: string,
  signal?: AbortSignal,
  onProgress?: (fraction: number) => void,
): Promise<CloudEncodeResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.responseType = 'blob';
    for (const [k, v] of Object.entries(getTunnelHeaders(url))) {
      xhr.setRequestHeader(k, v);
    }

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException('Download cancelled.', 'AbortError'));
    };
    if (signal) {
      if (signal.aborted) {
        reject(new DOMException('Download cancelled.', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => signal?.removeEventListener('abort', onAbort);

    xhr.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(1, ev.loaded / ev.total));
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        const blob = xhr.response as Blob;
        if (!blob || blob.size === 0) {
          reject(new Error('Cloud worker returned an empty MP4.'));
          return;
        }
        resolve({
          blob,
          engineHeader: xhr.getResponseHeader('X-CompressIt-Engine') || 'cloud-gpu',
          codecHeader: xhr.getResponseHeader('X-CompressIt-Codec') || 'H.264 (Cloud)',
        });
      } else {
        reject(new Error(`Failed to download cloud render (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error('Network interrupted while downloading finished video from Cloud Worker.'));
    };

    xhr.send();
  });
}

async function encodeViaChunkedAsyncJob(
  baseUrl: string,
  params: CloudEncodeParams,
): Promise<CloudEncodeResult> {
  const optionsPayload = {
    targetWidth: params.targetWidth,
    targetHeight: params.targetHeight,
    downscale: params.downscale,
    fpsCap: params.fpsCap,
    fpsBoost: params.fpsBoost,
    sourceFps: params.sourceFps,
    mode: params.mode,
    targetVideoBitrateBps: params.targetVideoBitrateBps,
    audioBitrateKbps: params.audioBitrateKbps,
    hasAudio: params.hasAudio,
    canCopyAudio: params.canCopyAudio,
    enhanceQuality: params.enhanceQuality,
    tonemapHdr: params.tonemapHdr,
    isHdrSource: params.isHdrSource,
    colorPrimaries: params.colorPrimaries,
  };

  // 1. Create async job session
  params.onStatus?.('Opening chunked Cloud GPU session…', 'Resilient 4 MB chunks · auto-retry enabled');
  const createRes = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    mode: 'cors',
    headers: { ...getTunnelHeaders(baseUrl), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: params.filename || 'video.mp4',
      size: params.file.size,
      duration: params.duration,
      options: optionsPayload,
    }),
    signal: params.signal,
  });

  if (createRes.status === 404) {
    throw new Error('LEGACY_WORKER_ONLY');
  }

  if (!createRes.ok) {
    let msg = `Could not start Cloud job (HTTP ${createRes.status})`;
    try {
      const data = (await createRes.json()) as { detail?: string };
      if (data.detail) msg = data.detail;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const created = (await createRes.json()) as {
    id: string;
    chunkSize?: number;
    concurrency?: number;
  };
  const jobId = created.id;
  const chunkSize = created.chunkSize || DEFAULT_CHUNK_SIZE;
  const concurrency = Math.max(1, Math.min(4, created.concurrency || DEFAULT_UPLOAD_CONCURRENCY));

  const cancelRemote = () => {
    void fetch(`${baseUrl}/api/jobs/${jobId}/cancel`, {
      method: 'POST',
      mode: 'cors',
      headers: getTunnelHeaders(baseUrl),
      keepalive: true,
    }).catch(() => {});
  };

  const onAbort = () => cancelRemote();
  params.signal?.addEventListener('abort', onAbort, { once: true });

  try {
    // 2. Upload file with parallel chunk worker pool (2-3x faster over high-latency links)
    const totalBytes = params.file.size;
    const uploadStarted = performance.now();
    const chunks: Array<{ offset: number; end: number }> = [];
    for (let pos = 0; pos < totalBytes; pos += chunkSize) {
      chunks.push({ offset: pos, end: Math.min(totalBytes, pos + chunkSize) });
    }

    let nextIndex = 0;
    let uploadedBytes = 0;

    const updateUploadHud = () => {
      const pct = Math.round((uploadedBytes / Math.max(1, totalBytes)) * 100);
      const elapsedSec = Math.max(0.2, (performance.now() - uploadStarted) / 1000);
      const mbps = uploadedBytes > 0 ? ((uploadedBytes / (1024 * 1024)) / elapsedSec).toFixed(1) : null;
      params.onProgress?.((uploadedBytes / Math.max(1, totalBytes)) * 0.35);
      params.onStatus?.(
        `Uploading to Cloud GPU… ${pct}%`,
        mbps
          ? `${mbps} MB/s · ${(uploadedBytes / (1024 * 1024)).toFixed(1)} / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB`
          : `${concurrency}× parallel chunks`,
      );
    };

    updateUploadHud();

    const workerCount = Math.min(concurrency, Math.max(1, chunks.length));
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (true) {
          const idx = nextIndex++;
          if (idx >= chunks.length) break;
          const part = chunks[idx];
          const slice = params.file.slice(part.offset, part.end);
          await uploadChunkWithRetry(
            `${baseUrl}/api/jobs/${jobId}/chunk`,
            slice,
            part.offset,
            params.signal,
          );
          uploadedBytes += part.end - part.offset;
          updateUploadHud();
        }
      }),
    );

    // 3. Kick off background encoding on Cloud GPU
    params.onStatus?.('Upload complete · starting Cloud GPU encode…');
    params.onProgress?.(0.36);

    const startRes = await fetch(`${baseUrl}/api/jobs/${jobId}/start`, {
      method: 'POST',
      mode: 'cors',
      headers: getTunnelHeaders(baseUrl),
      signal: params.signal,
    });
    if (!startRes.ok) {
      throw new Error(`Failed to trigger Cloud encode (HTTP ${startRes.status})`);
    }

    // 4. Poll status every 1.2s (immune to Cloudflare's 100-second HTTP timeout!)
    let consecutiveErrors = 0;
    while (true) {
      await sleep(1100, params.signal);

      let statusData: {
        status: string;
        progress: number;
        speed?: string;
        message?: string;
        error?: string | null;
      };

      try {
        const res = await fetch(`${baseUrl}/api/jobs/${jobId}/status`, {
          method: 'GET',
          mode: 'cors',
          cache: 'no-store',
          headers: getTunnelHeaders(baseUrl),
          signal: params.signal,
        });
        if (!res.ok) {
          throw new Error(`Status HTTP ${res.status}`);
        }
        statusData = (await res.json()) as typeof statusData;
        consecutiveErrors = 0;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        consecutiveErrors += 1;
        if (consecutiveErrors >= MAX_POLL_ERRORS) {
          throw new Error(
            'Lost connection to the Cloud Worker while polling progress. Check that your Colab cell is still running.',
          );
        }
        params.onStatus?.(
          `Reconnecting to Cloud Worker (${consecutiveErrors}/${MAX_POLL_ERRORS})…`,
          'Waiting for temporary network blip to clear',
        );
        continue;
      }

      if (statusData.status === 'error') {
        throw new Error(statusData.error || 'Cloud GPU encoding failed.');
      }
      if (statusData.status === 'cancelled') {
        throw new DOMException('Cloud render cancelled.', 'AbortError');
      }

      const encFrac = Math.max(0, Math.min(1, statusData.progress || 0));
      params.onProgress?.(0.36 + encFrac * 0.5);
      params.onStatus?.(
        statusData.message || `Encoding on Cloud GPU… ${Math.round(encFrac * 100)}%`,
        statusData.speed ? `Speed: ${statusData.speed} · No 100s timeout` : 'Running in cloud background thread',
      );

      if (statusData.status === 'done') {
        break;
      }
    }

    // 5. Download finished MP4 (worker deletes temp files immediately after streaming)
    params.onStatus?.('Downloading finished video from Cloud GPU…', 'Temp files auto-delete right after download');
    const result = await downloadBlobWithProgress(
      `${baseUrl}/api/jobs/${jobId}/result`,
      params.signal,
      (dlFrac) => {
        params.onProgress?.(0.86 + dlFrac * 0.14);
        params.onStatus?.(`Downloading finished video… ${Math.round(dlFrac * 100)}%`);
      },
    );

    params.onProgress?.(1);
    return result;
  } finally {
    params.signal?.removeEventListener('abort', onAbort);
  }
}

export async function encodeWithCloudWorker(
  params: CloudEncodeParams,
): Promise<CloudEncodeResult> {
  const baseUrl = normalizeWorkerUrl(params.workerUrl);

  try {
    return await encodeViaChunkedAsyncJob(baseUrl, params);
  } catch (err) {
    if (err instanceof Error && err.message === 'LEGACY_WORKER_ONLY') {
      throw new Error(
        'Your Colab worker is running an older v1 server. Click Stop + Play in Google Colab once to pull the faster v2 chunked worker automatically.',
      );
    }
    throw err;
  }
}
