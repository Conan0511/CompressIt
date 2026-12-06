import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  type ConversionAudioOptions,
  type ConversionVideoOptions,
} from 'mediabunny';
import { createGpuFrameProcessor, type GpuFrameProcessor } from './gpuFrameProcessor';

export interface WebCodecsEncodeParams {
  file: Blob;
  codec: 'avc' | 'hevc';
  targetWidth: number;
  targetHeight: number;
  targetVideoBitrateBps: number;
  fpsCap: 'source' | '60' | '30';
  forceFps60?: boolean;
  blendTo60Fps?: boolean;
  enhanceQuality?: boolean;
  sourceFps: number | null;
  audioBitrateKbps: number;
  hasAudio: boolean;
  forceTranscodeAudio?: boolean;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export interface WebCodecsEncodeResult {
  blob: Blob;
  codecUsed: 'avc' | 'hevc';
}

async function runSingleWebCodecsPass(
  params: WebCodecsEncodeParams,
  hardwareAcceleration: 'prefer-hardware' | 'no-preference',
): Promise<WebCodecsEncodeResult> {
  const input = new Input({
    source: new BlobSource(params.file),
    formats: ALL_FORMATS,
  });

  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target,
  });

  const needsGpuShader = Boolean(params.enhanceQuality || params.blendTo60Fps);
  let gpuProcessor: GpuFrameProcessor | null = null;

  if (needsGpuShader) {
    gpuProcessor = createGpuFrameProcessor({
      width: params.targetWidth,
      height: params.targetHeight,
      enhanceQuality: Boolean(params.enhanceQuality),
      blendTo60Fps: Boolean(params.blendTo60Fps),
    });
    if (!gpuProcessor) {
      input.dispose();
      throw new Error('WebGL GPU frame processor is unavailable in this browser.');
    }
  }

  const videoOptions: ConversionVideoOptions = {
    codec: params.codec,
    width: params.targetWidth,
    height: params.targetHeight,
    fit: 'fill',
    bitrate: params.targetVideoBitrateBps,
    keyFrameInterval: 2,
    hardwareAcceleration,
    forceTranscode: true,
  };

  if (gpuProcessor) {
    videoOptions.process = gpuProcessor.processSample;
    videoOptions.processedWidth = params.targetWidth;
    videoOptions.processedHeight = params.targetHeight;
  }

  // Note: when blendTo60Fps is true, gpuProcessor emits exact 60.00 fps blended VideoSamples
  // from the original input frames, so we must NOT set frameRate=60 ahead of process().
  if (params.forceFps60 && !params.blendTo60Fps) {
    videoOptions.frameRate = 60;
  } else if (!params.blendTo60Fps && params.fpsCap !== 'source') {
    const capNum = Number(params.fpsCap);
    if (!params.sourceFps || params.sourceFps > capNum + 0.5) {
      videoOptions.frameRate = capNum;
    }
  }

  const audioOptions: ConversionAudioOptions = params.hasAudio
    ? {
        codec: 'aac',
        bitrate: params.audioBitrateKbps * 1000,
        numberOfChannels: 2,
        sampleRate: 48_000,
        forceTranscode: params.forceTranscodeAudio ?? false,
      }
    : { discard: true };

  let conversion: Conversion | null = null;
  let onAbort: (() => void) | null = null;

  try {
    conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      video: videoOptions,
      audio: audioOptions,
      tags: {
        comment: 'Enhanced by QualityMax',
      },
      showWarnings: false,
    });

    if (!conversion.isValid) {
      const reasons = conversion.discardedTracks
        .map((t) => `${t.track.type}: ${t.reason}`)
        .join('; ');
      throw new Error(
        `WebCodecs could not initialize conversion (${reasons || 'unsupported track configuration'}).`,
      );
    }

    conversion.onProgress = (progress: number) => {
      params.onProgress?.(Math.max(0, Math.min(1, progress)));
    };

    if (params.signal) {
      if (params.signal.aborted) {
        await conversion.cancel();
        throw new DOMException('Processing cancelled.', 'AbortError');
      }
      onAbort = () => {
        void conversion?.cancel();
      };
      params.signal.addEventListener('abort', onAbort, { once: true });
    }

    await conversion.execute();

    const buffer = target.buffer;
    if (!buffer || buffer.byteLength === 0) {
      throw new Error('WebCodecs encoder returned an empty MP4 buffer.');
    }

    return {
      blob: new Blob([buffer], { type: 'video/mp4' }),
      codecUsed: params.codec,
    };
  } finally {
    if (params.signal && onAbort) {
      params.signal.removeEventListener('abort', onAbort);
    }
    gpuProcessor?.dispose();
    input.dispose();
  }
}

export async function encodeWithWebCodecs(
  params: WebCodecsEncodeParams,
): Promise<WebCodecsEncodeResult> {
  try {
    return await runSingleWebCodecsPass(params, 'prefer-hardware');
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    return await runSingleWebCodecsPass(params, 'no-preference');
  }
}
