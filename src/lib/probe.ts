import {
  ALL_FORMATS,
  BlobSource,
  Input,
  QUALITY_HIGH,
  canEncodeVideo,
} from 'mediabunny';
import type { HardwareCapabilities, VideoMetadata } from './types';

export async function detectHardwareCapabilities(): Promise<HardwareCapabilities> {
  const hasWebCodecs =
    typeof globalThis !== 'undefined' &&
    typeof globalThis.VideoEncoder === 'function' &&
    typeof globalThis.VideoDecoder === 'function';

  if (!hasWebCodecs) {
    return { webCodecs: false, avcHardware: false, hevcHardware: false };
  }

  const probeOpts = {
    width: 1080,
    height: 1920,
    quality: QUALITY_HIGH,
    hardwareAcceleration: 'prefer-hardware' as const,
  };

  let avcHardware = false;
  let hevcHardware = false;

  try {
    avcHardware = await canEncodeVideo('avc', probeOpts);
  } catch {
    avcHardware = false;
  }

  try {
    hevcHardware = await canEncodeVideo('hevc', probeOpts);
  } catch {
    hevcHardware = false;
  }

  // Fallback check with no-preference if prefer-hardware returned false
  if (!avcHardware) {
    try {
      avcHardware = await canEncodeVideo('avc', {
        width: 1080,
        height: 1920,
        quality: QUALITY_HIGH,
      });
    } catch {
      avcHardware = false;
    }
  }

  return {
    webCodecs: avcHardware || hevcHardware,
    avcHardware,
    hevcHardware,
  };
}

async function probeWithHtmlVideo(file: Blob, name: string): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out reading video metadata.'));
    }, 8000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;
      cleanup();
      resolve({
        name,
        size: file.size,
        mimeType: file.type || 'video/mp4',
        duration,
        width,
        height,
        fps: null,
        videoBitrate: null,
        containerBitrate: duration > 0 ? Math.round((file.size * 8) / duration) : null,
        videoCodec: null,
        audioCodec: null,
        audioChannels: null,
        audioSampleRate: null,
        hasAudio: true,
        isHdr: false,
        colorTransfer: null,
        colorPrimaries: null,
        formatName: null,
      });
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new Error('Could not decode this video in the browser.'));
    };

    video.src = url;
  });
}

export async function probeVideoFile(file: Blob, fileName?: string): Promise<VideoMetadata> {
  const name = fileName ?? (file instanceof File ? file.name : 'video.mp4');
  let input: Input | null = null;

  try {
    input = new Input({
      source: new BlobSource(file),
      formats: ALL_FORMATS,
    });

    const [duration, format, videoTrack, audioTrack] = await Promise.all([
      input.computeDuration().catch(() => 0),
      input.getFormat().catch(() => null),
      input.getPrimaryVideoTrack().catch(() => null),
      input.getPrimaryAudioTrack().catch(() => null),
    ]);

    if (!videoTrack) {
      throw new Error('No video track found in this file.');
    }

    const [
      width,
      height,
      videoCodec,
      isHdr,
      colorSpace,
      packetStats,
      frameRateMetrics,
    ] = await Promise.all([
      videoTrack.getDisplayWidth().catch(() => videoTrack.displayWidth),
      videoTrack.getDisplayHeight().catch(() => videoTrack.displayHeight),
      videoTrack.getCodec().catch(() => null),
      videoTrack.hasHighDynamicRange().catch(() => false),
      videoTrack.getColorSpace().catch(() => ({}) as VideoColorSpaceInit),
      videoTrack.computePacketStats(120).catch(() => null),
      videoTrack.computeFrameRateMetrics({ targetPacketCount: 120 }).catch(() => null),
    ]);

    let audioCodec: string | null = null;
    let audioChannels: number | null = null;
    let audioSampleRate: number | null = null;

    if (audioTrack) {
      const [aCodec, aConfig] = await Promise.all([
        audioTrack.getCodec().catch(() => null),
        audioTrack.getDecoderConfig().catch(() => null),
      ]);
      audioCodec = aCodec;
      audioChannels = aConfig?.numberOfChannels ?? null;
      audioSampleRate = aConfig?.sampleRate ?? null;
    }

    const containerBitrate =
      duration > 0 ? Math.round((file.size * 8) / duration) : null;
    const videoBitrate =
      packetStats && Number.isFinite(packetStats.averageBitrate) && packetStats.averageBitrate > 0
        ? Math.round(packetStats.averageBitrate)
        : null;

    const rawFps =
      frameRateMetrics?.bestGuessFrameRate ??
      frameRateMetrics?.averageFrameRate ??
      packetStats?.averagePacketRate ??
      null;
    const fps =
      rawFps && Number.isFinite(rawFps) && rawFps > 0 && rawFps <= 240
        ? Math.round(rawFps * 100) / 100
        : null;

    const transfer: string | null = colorSpace?.transfer ?? null;
    const primaries: string | null = colorSpace?.primaries ?? null;
    const hdrDetected =
      isHdr ||
      transfer === 'pq' ||
      transfer === 'hlg' ||
      transfer === 'smpte2084' ||
      transfer === 'arib-std-b67' ||
      primaries === 'bt2020';

    return {
      name,
      size: file.size,
      mimeType: file.type || 'video/mp4',
      duration,
      width,
      height,
      fps,
      videoBitrate,
      containerBitrate,
      videoCodec,
      audioCodec,
      audioChannels,
      audioSampleRate,
      hasAudio: Boolean(audioTrack),
      isHdr: hdrDetected,
      colorTransfer: transfer,
      colorPrimaries: primaries,
      formatName: format?.name ?? null,
    };
  } catch (err) {
    if (typeof document !== 'undefined') {
      return probeWithHtmlVideo(file, name);
    }
    throw err;
  } finally {
    input?.dispose();
  }
}
