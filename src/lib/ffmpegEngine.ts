import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import type { FpsBoostMode } from './types';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadingPromise: Promise<FFmpeg> | null = null;

async function loadFfmpeg(onStatus?: (msg: string) => void): Promise<FFmpeg> {
  if (ffmpegInstance?.loaded) return ffmpegInstance;
  if (ffmpegLoadingPromise) return ffmpegLoadingPromise;

  ffmpegLoadingPromise = (async () => {
    onStatus?.('Loading FFmpeg.wasm core locally…');
    const ffmpeg = new FFmpeg();
    const base = `${window.location.origin}/ffmpeg`;

    try {
      await ffmpeg.load({
        coreURL: `${base}/ffmpeg-core.js`,
        wasmURL: `${base}/ffmpeg-core.wasm`,
      });
    } catch {
      onStatus?.('Retrying FFmpeg.wasm core via CDN…');
      await ffmpeg.load({
        coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.js',
        wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm',
      });
    }

    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoadingPromise;
  } catch (err) {
    ffmpegLoadingPromise = null;
    throw err;
  }
}

async function safeDelete(ffmpeg: FFmpeg, name: string): Promise<void> {
  try {
    await ffmpeg.deleteFile(name);
  } catch {
    // ignore missing file
  }
}

export interface FfmpegEncodeParams {
  file: Blob;
  inputExt: string;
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
  canCopyAudio?: boolean;
  enhanceQuality: boolean;
  tonemapHdr: boolean;
  isHdrSource: boolean;
  colorPrimaries: string | null;
  signal?: AbortSignal;
  onStatus?: (msg: string) => void;
  onProgress?: (fraction: number) => void;
}

export async function encodeWithFfmpeg(params: FfmpegEncodeParams): Promise<Blob> {
  const ffmpeg = await loadFfmpeg(params.onStatus);
  const jobId = Math.random().toString(36).slice(2, 8);
  const inName = `in_${jobId}.${params.inputExt || 'mp4'}`;
  const outName = `out_${jobId}.mp4`;

  const handleProgress = ({ progress }: { progress: number }) => {
    if (Number.isFinite(progress)) {
      params.onProgress?.(Math.max(0, Math.min(1, progress)));
    }
  };

  const handleAbort = () => {
    ffmpeg.terminate();
    ffmpegInstance = null;
    ffmpegLoadingPromise = null;
  };

  ffmpeg.on('progress', handleProgress);
  params.signal?.addEventListener('abort', handleAbort, { once: true });

  try {
    params.onStatus?.('Copying video into local FFmpeg memory…');
    await ffmpeg.writeFile(inName, await fetchFile(params.file));

    const filters: string[] = [];

    if (params.downscale) {
      filters.push(
        `scale=${params.targetWidth}:${params.targetHeight}:flags=bicubic`,
      );
    }

    if (params.fpsBoost === 'blend-60') {
      filters.push('minterpolate=fps=60:mi_mode=blend');
    } else if (params.fpsBoost === 'optical-flow-60') {
      filters.push(
        'minterpolate=fps=60:mi_mode=mci:mc_mode=obmc:me_mode=bilat:me=epzs:mb_size=16:search_param=16:scd=fdiff',
      );
    } else if (params.fpsBoost === 'dup-60') {
      filters.push('fps=60');
    }

    if (params.tonemapHdr && params.isHdrSource) {
      // Hable HDR -> BT.709 SDR tonemap (mirrors Anti-Lag SDR pipeline)
      filters.push(
        'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=2,zscale=t=bt709:m=bt709:r=tv,format=yuv420p',
      );
    } else if (params.tonemapHdr && params.colorPrimaries === 'bt2020') {
      filters.push(
        'zscale=p=bt709:t=bt709:m=bt709:r=limited:dither=error_diffusion,format=yuv420p',
      );
    }

    if (params.enhanceQuality) {
      // Fast 3x3 luma sharpen (~3x faster than 5x5 + hqdn3d in WASM) + gentle vibrance
      filters.push('unsharp=3:3:0.65:3:3:0.0,vibrance=intensity=0.10');
    }

    filters.push('format=yuv420p');

    const args: string[] = ['-hide_banner', '-y', '-i', inName, '-map', '0:v:0'];

    if (params.hasAudio) {
      args.push('-map', '0:a:0?');
    } else {
      args.push('-an');
    }

    if (filters.length > 0) {
      args.push('-vf', filters.join(','));
    }

    if (params.tonemapHdr) {
      args.push(
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-colorspace',
        'bt709',
        '-color_range',
        'tv',
      );
    }

    if (params.fpsBoost !== 'off') {
      args.push('-r', '60');
    } else if (params.fpsCap !== 'source') {
      const capNum = Number(params.fpsCap);
      if (!params.sourceFps || params.sourceFps > capNum + 0.5) {
        args.push('-r', String(capNum));
      }
    }

    args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-profile:v', 'high');

    if (params.mode === 'ultra-crf') {
      // High clarity CRF 18 capped at 14 Mbps with superfast preset (~3x faster in single-thread WASM)
      args.push('-preset', 'superfast', '-crf', '18', '-maxrate', '14000000', '-bufsize', '28000000');
    } else if (params.mode === 'vbv-7m') {
      args.push(
        '-preset',
        'veryfast',
        '-b:v',
        '7000000',
        '-maxrate',
        '7000000',
        '-bufsize',
        '7000000',
      );
      if (params.fpsBoost === 'off') {
        args.push('-vsync', '0');
      }
    } else if (params.mode === 'target-bitrate') {
      const bps = Math.max(250_000, Math.round(params.targetVideoBitrateBps));
      const maxrate = Math.round(bps * 1.25);
      const bufsize = Math.round(bps * 2);
      args.push(
        '-preset',
        'superfast',
        '-b:v',
        String(bps),
        '-maxrate',
        String(maxrate),
        '-bufsize',
        String(bufsize),
      );
    } else {
      // Constrained CRF 24 single-pass respecting target pixel-area maxrate ceiling
      const maxrate = Math.max(500_000, Math.round(params.targetVideoBitrateBps));
      const bufsize = Math.round(maxrate * 2);
      args.push(
        '-preset',
        'superfast',
        '-crf',
        '24',
        '-maxrate',
        String(maxrate),
        '-bufsize',
        String(bufsize),
      );
    }

    if (params.hasAudio) {
      if (params.canCopyAudio) {
        args.push('-c:a', 'copy');
      } else {
        args.push(
          '-c:a',
          'aac',
          '-profile:a',
          'aac_low',
          '-b:a',
          `${params.audioBitrateKbps}k`,
          '-ar',
          '48000',
          '-ac',
          '2',
        );
      }
    }

    args.push(
      '-metadata',
      'comment=Enhanced by QualityMax',
      '-movflags',
      '+faststart',
      outName,
    );

    params.onStatus?.(
      params.fpsBoost === 'optical-flow-60'
        ? 'Interpolating 60 FPS with Optical Flow (minterpolate) via FFmpeg.wasm…'
        : params.fpsBoost === 'blend-60'
          ? 'Converting to Smooth 60 FPS (Frame Blend) via FFmpeg.wasm…'
          : params.fpsBoost === 'dup-60'
            ? 'Converting to 60 FPS via FFmpeg.wasm…'
            : params.mode === 'vbv-7m'
              ? 'Encoding Anti-Lag SDR (7 Mbps VBV) via FFmpeg.wasm…'
              : 'Encoding H.264 MP4 via FFmpeg.wasm…',
    );

    let exitCode = await ffmpeg.exec(args);

    // If zscale/tonemap filter isn't compiled in the core build, gracefully retry with standard yuv420p
    if (exitCode !== 0 && params.tonemapHdr) {
      params.onStatus?.('Retrying SDR encode without zscale filter…');
      const fallbackArgs = args.map((arg, idx) =>
        args[idx - 1] === '-vf'
          ? params.downscale
            ? `scale=${params.targetWidth}:${params.targetHeight}:flags=lanczos,format=yuv420p`
            : 'format=yuv420p'
          : arg,
      );
      exitCode = await ffmpeg.exec(fallbackArgs);
    }

    if (params.signal?.aborted) {
      throw new DOMException('Processing cancelled.', 'AbortError');
    }

    if (exitCode !== 0) {
      throw new Error(`FFmpeg.wasm exited with status code ${exitCode}.`);
    }

    const data = await ffmpeg.readFile(outName);
    if (!(data instanceof Uint8Array) || data.byteLength === 0) {
      throw new Error('FFmpeg.wasm produced an empty output file.');
    }

    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    return new Blob([copy], { type: 'video/mp4' });
  } finally {
    ffmpeg.off('progress', handleProgress);
    params.signal?.removeEventListener('abort', handleAbort);
    if (ffmpegInstance?.loaded) {
      await safeDelete(ffmpeg, inName);
      await safeDelete(ffmpeg, outName);
    }
  }
}

/**
 * Normalizes audio to AAC-LC 48kHz stereo while stream-copying video losslessly.
 * Used as an automatic rescue step when Silent-Tail patch encounters non-AAC or mono audio.
 */
export async function normalizeAudioForSilentTail(
  file: Blob,
  audioBitrateKbps = 192,
  onStatus?: (msg: string) => void,
): Promise<Blob> {
  const ffmpeg = await loadFfmpeg(onStatus);
  const jobId = Math.random().toString(36).slice(2, 8);
  const inName = `norm_in_${jobId}.mp4`;
  const outName = `norm_out_${jobId}.mp4`;

  try {
    onStatus?.('Normalizing audio track to AAC-LC 48 kHz stereo (video untouched)…');
    await ffmpeg.writeFile(inName, await fetchFile(file));

    const code = await ffmpeg.exec([
      '-hide_banner',
      '-y',
      '-i',
      inName,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-profile:a',
      'aac_low',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-b:a',
      `${audioBitrateKbps}k`,
      '-movflags',
      '+faststart',
      outName,
    ]);

    if (code !== 0) {
      throw new Error(`Audio normalization failed (exit code ${code}).`);
    }

    const data = await ffmpeg.readFile(outName);
    if (!(data instanceof Uint8Array) || data.byteLength === 0) {
      throw new Error('Audio normalization returned an empty file.');
    }
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    return new Blob([copy], { type: 'video/mp4' });
  } finally {
    if (ffmpegInstance?.loaded) {
      await safeDelete(ffmpeg, inName);
      await safeDelete(ffmpeg, outName);
    }
  }
}

/**
 * Applies the FPS Method (-itsscale 2) via FFmpeg.wasm without re-encoding video.
 */
export async function applyFpsItsscalePatch(
  file: Blob,
  onStatus?: (msg: string) => void,
): Promise<Blob> {
  const ffmpeg = await loadFfmpeg(onStatus);
  const jobId = Math.random().toString(36).slice(2, 8);
  const inName = `fps_in_${jobId}.mp4`;
  const outName = `fps_out_${jobId}.mp4`;

  try {
    onStatus?.('Applying FPS timestamp patch (-itsscale 2, lossless stream copy)…');
    await ffmpeg.writeFile(inName, await fetchFile(file));

    const code = await ffmpeg.exec([
      '-hide_banner',
      '-y',
      '-itsscale',
      '2',
      '-i',
      inName,
      '-c:v',
      'copy',
      '-c:a',
      'copy',
      '-movflags',
      '+faststart',
      outName,
    ]);

    if (code !== 0) {
      throw new Error(`FPS patch failed (exit code ${code}).`);
    }

    const data = await ffmpeg.readFile(outName);
    if (!(data instanceof Uint8Array) || data.byteLength === 0) {
      throw new Error('FPS patch returned an empty file.');
    }
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    return new Blob([copy], { type: 'video/mp4' });
  } finally {
    if (ffmpegInstance?.loaded) {
      await safeDelete(ffmpeg, inName);
      await safeDelete(ffmpeg, outName);
    }
  }
}

/**
 * Applies the 720p60 Method: copies video, encodes AAC audio, wraps into MPEG-TS with .mp4 extension.
 */
export async function applyMpegTs720p60Remux(
  file: Blob,
  onStatus?: (msg: string) => void,
): Promise<Blob> {
  const ffmpeg = await loadFfmpeg(onStatus);
  const jobId = Math.random().toString(36).slice(2, 8);
  const inName = `ts_in_${jobId}.mp4`;
  const outName = `ts_out_${jobId}.ts`;

  try {
    onStatus?.('Remuxing into MPEG-TS container (-c:v copy -c:a aac -f mpegts)…');
    await ffmpeg.writeFile(inName, await fetchFile(file));

    const code = await ffmpeg.exec([
      '-hide_banner',
      '-y',
      '-i',
      inName,
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-f',
      'mpegts',
      outName,
    ]);

    if (code !== 0) {
      throw new Error(`MPEG-TS remux failed (exit code ${code}).`);
    }

    const data = await ffmpeg.readFile(outName);
    if (!(data instanceof Uint8Array) || data.byteLength === 0) {
      throw new Error('MPEG-TS remux returned an empty file.');
    }
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    return new Blob([copy], { type: 'video/mp2t' });
  } finally {
    if (ffmpegInstance?.loaded) {
      await safeDelete(ffmpeg, inName);
      await safeDelete(ffmpeg, outName);
    }
  }
}
