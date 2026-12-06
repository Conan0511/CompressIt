import type { CloudWorkerHealth, FpsBoostMode } from './types';

export const CLOUD_WORKER_STORAGE_KEY = 'compressit_cloud_worker_url';
export const COLAB_NOTEBOOK_URL =
  'https://colab.research.google.com/github/Conan0511/CompressIt/blob/main/colab/CompressIt_GPU_Worker.ipynb';

export function normalizeWorkerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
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
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${url}/health`, {
      method: 'GET',
      mode: 'cors',
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Worker responded with HTTP ${res.status}`);
    }

    const data = (await res.json()) as Partial<CloudWorkerHealth> & { status?: string };
    if (data.status !== 'ok') {
      throw new Error('Endpoint did not return a valid CompressIt /health response.');
    }

    return {
      ok: true,
      url,
      gpu: Boolean(data.gpu),
      gpuName: data.gpuName || (data.gpu ? 'Cloud GPU' : 'Cloud CPU'),
      nvenc: Boolean(data.nvenc),
      rife: Boolean(data.rife),
      maxUploadMb: typeof data.maxUploadMb === 'number' ? data.maxUploadMb : 400,
      latencyMs: Math.round(performance.now() - started),
    };
  } catch (err) {
    const message =
      err instanceof DOMException && err.name === 'AbortError'
        ? 'Timed out connecting to worker (check that Colab cell is running).'
        : err instanceof Error
          ? err.message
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
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export interface CloudEncodeParams {
  workerUrl: string;
  file: Blob;
  filename: string;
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

export function encodeWithCloudWorker(params: CloudEncodeParams): Promise<CloudEncodeResult> {
  return new Promise((resolve, reject) => {
    const url = `${normalizeWorkerUrl(params.workerUrl)}/api/process`;
    const form = new FormData();
    form.append('file', params.file, params.filename || 'video.mp4');
    form.append(
      'options',
      JSON.stringify({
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
        tonemapHdr: params.tonemapHdr,
        isHdrSource: params.isHdrSource,
        colorPrimaries: params.colorPrimaries,
      }),
    );

    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.responseType = 'blob';

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException('Cloud render cancelled.', 'AbortError'));
    };

    if (params.signal) {
      if (params.signal.aborted) {
        reject(new DOMException('Cloud render cancelled.', 'AbortError'));
        return;
      }
      params.signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      params.signal?.removeEventListener('abort', onAbort);
    };

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const frac = ev.loaded / ev.total;
        params.onProgress?.(Math.min(0.45, frac * 0.45));
        params.onStatus?.(
          `Uploading to Cloud GPU… ${Math.round(frac * 100)}%`,
          'Direct HTTPS transfer to your worker',
        );
      }
    };

    xhr.upload.onload = () => {
      params.onProgress?.(0.5);
      params.onStatus?.(
        params.fpsBoost !== 'off'
          ? 'Rendering 60 FPS on Cloud GPU (NVENC / FFmpeg)…'
          : 'Encoding video on Cloud GPU…',
        'Temp files auto-delete right after download',
      );
    };

    xhr.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const frac = ev.loaded / ev.total;
        params.onProgress?.(0.75 + frac * 0.23);
        params.onStatus?.(`Downloading finished video… ${Math.round(frac * 100)}%`);
      } else {
        params.onProgress?.(0.8);
      }
    };

    xhr.onload = async () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        const blob = xhr.response as Blob;
        if (!blob || blob.size === 0) {
          reject(new Error('Cloud worker returned an empty video file.'));
          return;
        }
        const engineHeader = xhr.getResponseHeader('X-CompressIt-Engine') || 'cloud-gpu';
        const codecHeader = xhr.getResponseHeader('X-CompressIt-Codec') || 'H.264 (Cloud)';
        params.onProgress?.(1);
        resolve({ blob, engineHeader, codecHeader });
        return;
      }

      let detail = `Cloud worker error (HTTP ${xhr.status})`;
      try {
        const text = await (xhr.response as Blob).text();
        const parsed = JSON.parse(text) as { detail?: string };
        if (parsed.detail) detail = parsed.detail;
      } catch {
        // fallback to status message
      }
      reject(new Error(detail));
    };

    xhr.onerror = () => {
      cleanup();
      reject(
        new Error(
          'Lost connection to the Cloud Worker. Make sure your Colab cell or Modal endpoint is running.',
        ),
      );
    };

    params.onStatus?.('Connecting to Cloud GPU Worker…');
    xhr.send(form);
  });
}
