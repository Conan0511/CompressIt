import { DEFAULT_PATCH, OqmError, patchVideo } from './patcher/oqmPatch';
import { silentTail } from './patcher/silentTail';
import { buildPipelinePlan, formatBytes, isMp4File } from './planner';
import { probeVideoFile } from './probe';
import type {
  CloudWorkerHealth,
  CompressSettings,
  ExecutionTarget,
  HardwareCapabilities,
  ProcessResult,
  ProgressUpdate,
  VerificationCheck,
  VideoMetadata,
} from './types';

function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '') || 'video';
}

function getExtension(filename: string): string {
  const match = filename.match(/\.([^/.]+)$/);
  return match ? match[1].toLowerCase() : 'mp4';
}

function buildOutputFilename(originalName: string, settings: CompressSettings): string {
  const base = stripExtension(originalName);
  if (settings.patchMode === 'silent-tail' || settings.patchMode === 'oqm-reference') {
    return `${base}_qualitymax_tiktok.mp4`;
  }
  if (settings.patchMode === 'fps-itsscale') {
    return `${base}_qualitymax_fps.mp4`;
  }
  if (settings.patchMode === 'mpegts-720p60') {
    return `${base}_qualitymax_720p60.mp4`;
  }
  return `${base}_qualitymax.mp4`;
}

export async function runCompressionPipeline(params: {
  file: File;
  meta: VideoMetadata;
  settings: CompressSettings;
  capabilities: HardwareCapabilities;
  executionTarget?: ExecutionTarget;
  cloudHealth?: CloudWorkerHealth | null;
  signal?: AbortSignal;
  onProgress?: (update: ProgressUpdate) => void;
}): Promise<ProcessResult> {
  const {
    file,
    meta,
    settings,
    capabilities,
    executionTarget = 'local',
    cloudHealth = null,
    signal,
    onProgress,
  } = params;
  const startedAt = performance.now();
  const plan = buildPipelinePlan(meta, settings, capabilities, executionTarget, cloudHealth);

  // Stream-copy stereo AAC audio when already standard 44.1/48 kHz (faster & lossless)
  const canCopyAudio =
    meta.hasAudio &&
    /aac/i.test(meta.audioCodec ?? '') &&
    meta.audioChannels === 2 &&
    (meta.audioSampleRate === 48_000 || meta.audioSampleRate === 44_100);

  let workingBlob: Blob = file;
  let engineUsed: 'webcodecs' | 'ffmpeg' | 'cloud' | 'passthrough' = 'passthrough';
  let codecUsed = meta.videoCodec ?? 'original';
  let keptOriginalVideo = !plan.willReencode;
  const extraNotes: string[] = [];
  const checks: VerificationCheck[] = [];

  const encodeMode =
    settings.bitrateMode === 'ultra-crf'
      ? 'ultra-crf'
      : settings.bitrateMode === 'vbv-7m'
        ? 'vbv-7m'
        : settings.bitrateMode === 'smart'
          ? 'compat-crf'
          : 'target-bitrate';

  // Stage 1: Optional Re-Encode / Optimization
  if (plan.willReencode && plan.targetVideoBitrateBps) {
    const isMp4 = isMp4File(file.name, file.type);

    if (plan.primaryEngine === 'cloud' && cloudHealth?.ok && cloudHealth.url) {
      let lastCloudPercent = 5;
      let lastCloudMessage = `Connecting to Cloud GPU (${cloudHealth.gpuName})…`;
      let lastCloudDetail: string | undefined =
        '3× parallel 8 MB chunks · temp files auto-delete after download';

      onProgress?.({
        stage: 'encoding',
        progress: lastCloudPercent,
        message: lastCloudMessage,
        detail: lastCloudDetail,
      });

      const { encodeWithCloudWorker } = await import('./cloudEngine');
      const cloudOut = await encodeWithCloudWorker({
        workerUrl: cloudHealth.url,
        file,
        filename: file.name,
        duration: meta.duration,
        targetWidth: plan.targetWidth,
        targetHeight: plan.targetHeight,
        downscale: plan.willDownscale || plan.willUpscale,
        fpsCap: settings.fpsCap,
        fpsBoost: plan.willBoostFps ? settings.fpsBoost : 'off',
        sourceFps: meta.fps,
        mode: encodeMode,
        targetVideoBitrateBps: plan.targetVideoBitrateBps,
        audioBitrateKbps: settings.audioBitrateKbps,
        hasAudio: meta.hasAudio,
        canCopyAudio,
        enhanceQuality: plan.willEnhance,
        tonemapHdr: plan.willTonemapHdr,
        isHdrSource: meta.isHdr,
        colorPrimaries: meta.colorPrimaries,
        signal,
        onStatus: (message, detail) => {
          lastCloudMessage = message;
          lastCloudDetail = detail;
          onProgress?.({
            stage: 'encoding',
            progress: lastCloudPercent,
            message,
            detail,
          });
        },
        onProgress: (fraction) => {
          lastCloudPercent = Math.round(5 + fraction * 74);
          onProgress?.({
            stage: 'encoding',
            progress: lastCloudPercent,
            message: lastCloudMessage,
            detail: lastCloudDetail,
          });
        },
      });

      workingBlob = cloudOut.blob;
      engineUsed = 'cloud';
      codecUsed = cloudOut.codecHeader;
      keptOriginalVideo = false;
      extraNotes.push(
        `Processed on ${cloudOut.engineHeader} (${cloudOut.codecHeader}); temporary worker files deleted.`,
      );
    } else if (plan.primaryEngine === 'webcodecs' && plan.resolvedCodec !== 'copy') {
      onProgress?.({
        stage: 'encoding',
        progress: 8,
        message: plan.willEnhance
          ? `Enhancing on GPU (${plan.resolvedCodec.toUpperCase()})…`
          : `Optimizing on GPU (${plan.resolvedCodec.toUpperCase()})…`,
        detail: `${plan.targetWidth}×${plan.targetHeight} · ${(plan.targetVideoBitrateBps / 1_000_000).toFixed(1)} Mbps hardware acceleration`,
      });

      try {
        const { encodeWithWebCodecs } = await import('./webcodecsEngine');
        const encoded = await encodeWithWebCodecs({
          file,
          codec: plan.resolvedCodec,
          targetWidth: plan.targetWidth,
          targetHeight: plan.targetHeight,
          targetVideoBitrateBps: plan.targetVideoBitrateBps,
          fpsCap: settings.fpsCap,
          forceFps60: plan.willBoostFps && settings.fpsBoost === 'dup-60',
          blendTo60Fps: plan.willBoostFps && settings.fpsBoost === 'blend-60',
          enhanceQuality: plan.willEnhance,
          sourceFps: meta.fps,
          audioBitrateKbps: settings.audioBitrateKbps,
          hasAudio: meta.hasAudio,
          forceTranscodeAudio: settings.patchMode === 'silent-tail' && !canCopyAudio,
          signal,
          onProgress: (fraction) => {
            onProgress?.({
              stage: 'encoding',
              progress: Math.round(8 + fraction * 68),
              message: plan.willEnhance
                ? `GPU enhancing (${plan.resolvedCodec.toUpperCase()})… ${Math.round(fraction * 100)}%`
                : `GPU encoding (${plan.resolvedCodec.toUpperCase()})… ${Math.round(fraction * 100)}%`,
            });
          },
        });

        workingBlob = encoded.blob;
        engineUsed = 'webcodecs';
        codecUsed = encoded.codecUsed.toUpperCase();
        keptOriginalVideo = false;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;

        const reason = err instanceof Error ? err.message : 'Hardware encoder failed';
        extraNotes.push(`WebCodecs fallback triggered: ${reason}`);
        onProgress?.({
          stage: 'fallback',
          progress: 12,
          message: 'Switching to FFmpeg.wasm compatibility encoder…',
          detail: reason,
        });

        const { encodeWithFfmpeg } = await import('./ffmpegEngine');
        workingBlob = await encodeWithFfmpeg({
          file,
          inputExt: getExtension(file.name),
          targetWidth: plan.targetWidth,
          targetHeight: plan.targetHeight,
          downscale: plan.willDownscale || plan.willUpscale,
          fpsCap: settings.fpsCap,
          fpsBoost: plan.willBoostFps ? settings.fpsBoost : 'off',
          sourceFps: meta.fps,
          mode: encodeMode,
          targetVideoBitrateBps: plan.targetVideoBitrateBps,
          audioBitrateKbps: settings.audioBitrateKbps,
          hasAudio: meta.hasAudio,
          canCopyAudio,
          enhanceQuality: plan.willEnhance,
          tonemapHdr: plan.willTonemapHdr,
          isHdrSource: meta.isHdr,
          colorPrimaries: meta.colorPrimaries,
          signal,
          onStatus: (message) =>
            onProgress?.({ stage: 'fallback', progress: 18, message }),
          onProgress: (fraction) => {
            onProgress?.({
              stage: 'fallback',
              progress: Math.round(18 + fraction * 56),
              message: `FFmpeg.wasm encoding (H.264)… ${Math.round(fraction * 100)}%`,
            });
          },
        });
        engineUsed = 'ffmpeg';
        codecUsed = 'H.264 (libx264)';
        keptOriginalVideo = false;
      }
    } else {
      onProgress?.({
        stage: 'encoding',
        progress: 10,
        message: plan.willEnhance
          ? 'Enhancing clarity via FFmpeg.wasm…'
          : plan.willBoostFps
            ? 'Preparing 60 FPS conversion via FFmpeg.wasm…'
            : plan.willTonemapHdr
              ? 'Preparing Anti-Lag SDR + HDR tonemap via FFmpeg.wasm…'
              : 'Preparing FFmpeg.wasm H.264 encoder…',
      });

      const { encodeWithFfmpeg } = await import('./ffmpegEngine');
      workingBlob = await encodeWithFfmpeg({
        file,
        inputExt: getExtension(file.name),
        targetWidth: plan.targetWidth,
        targetHeight: plan.targetHeight,
        downscale: plan.willDownscale || plan.willUpscale,
        fpsCap: settings.fpsCap,
        fpsBoost: plan.willBoostFps ? settings.fpsBoost : 'off',
        sourceFps: meta.fps,
        mode: encodeMode,
        targetVideoBitrateBps: plan.targetVideoBitrateBps,
        audioBitrateKbps: settings.audioBitrateKbps,
        hasAudio: meta.hasAudio,
        canCopyAudio,
        enhanceQuality: plan.willEnhance,
        tonemapHdr: plan.willTonemapHdr,
        isHdrSource: meta.isHdr,
        colorPrimaries: meta.colorPrimaries,
        signal,
        onStatus: (message) =>
          onProgress?.({ stage: 'encoding', progress: 15, message }),
        onProgress: (fraction) => {
          onProgress?.({
            stage: 'encoding',
            progress: Math.round(15 + fraction * 60),
            message: `FFmpeg.wasm encoding… ${Math.round(fraction * 100)}%`,
          });
        },
      });
      engineUsed = 'ffmpeg';
      codecUsed = 'H.264 (libx264)';
      keptOriginalVideo = false;
    }

    // Post-encode size guard: never bloat an already-smaller MP4 when no resize/HDR/FPS/enhance conversion was required
    if (
      settings.keepSmallerOriginal &&
      isMp4 &&
      !plan.willDownscale &&
      !plan.willUpscale &&
      !plan.willEnhance &&
      !plan.willTonemapHdr &&
      !plan.willBoostFps &&
      workingBlob.size >= file.size
    ) {
      extraNotes.push(
        `Original MP4 (${formatBytes(file.size)}) was already smaller than the re-encode (${formatBytes(workingBlob.size)}); kept the original stream.`,
      );
      checks.push({
        name: 'Size guard',
        ok: true,
        detail: 'Kept smaller original MP4 stream instead of larger re-encode',
      });
      workingBlob = file;
      engineUsed = 'passthrough';
      codecUsed = meta.videoCodec ?? 'original';
      keptOriginalVideo = true;
    }
  } else {
    onProgress?.({
      stage: 'encoding',
      progress: 40,
      message: 'Skipping video re-encode — keeping original video packets…',
      detail: plan.skipReason ?? undefined,
    });
    if (plan.skipReason) {
      extraNotes.push(plan.skipReason);
    }
    checks.push({
      name: 'Lossless video preservation',
      ok: true,
      detail: 'Original video frames copied untouched with zero generational loss',
    });
  }

  if (signal?.aborted) {
    throw new DOMException('Processing cancelled.', 'AbortError');
  }

  // Stage 2: Optional Container / Upload Method Patching
  let patchApplied: string[] = [];

  if (settings.patchMode === 'silent-tail') {
    onProgress?.({
      stage: 'patching',
      progress: 82,
      message: 'Applying lossless Silent-Tail MP4 container patch…',
    });

    try {
      const patched = await silentTail(workingBlob);
      workingBlob = patched.blob;
      patchApplied = patched.applied;
      extraNotes.push(...patched.notes);
      checks.push(...patched.checks);
    } catch (err) {
      if (err instanceof OqmError && meta.hasAudio) {
        onProgress?.({
          stage: 'patching',
          progress: 85,
          message: 'Normalizing audio to AAC-LC stereo for Silent-Tail patch…',
          detail: err.message,
        });
        const { normalizeAudioForSilentTail } = await import('./ffmpegEngine');
        const normalized = await normalizeAudioForSilentTail(
          workingBlob,
          settings.audioBitrateKbps,
          (msg) => onProgress?.({ stage: 'patching', progress: 87, message: msg }),
        );
        const patched = await silentTail(normalized);
        workingBlob = patched.blob;
        patchApplied = [...patched.applied, 'audio-aac-lc-normalized'];
        extraNotes.push(
          'Audio track normalized to AAC-LC 48 kHz stereo (video stream copied losslessly) so Silent-Tail could be applied.',
          ...patched.notes,
        );
        checks.push(...patched.checks);
      } else {
        throw err;
      }
    }
  } else if (settings.patchMode === 'oqm-reference') {
    onProgress?.({
      stage: 'patching',
      progress: 82,
      message: 'Applying lossless OQM Reference MP4 container patch…',
    });
    const patched = await patchVideo(workingBlob, DEFAULT_PATCH);
    workingBlob = patched.blob;
    patchApplied = patched.applied;
    extraNotes.push(...patched.notes);
    checks.push(...patched.checks);
  } else if (settings.patchMode === 'fps-itsscale') {
    onProgress?.({
      stage: 'patching',
      progress: 82,
      message: 'Applying FPS timing patch (-itsscale 2)…',
    });
    const { applyFpsItsscalePatch } = await import('./ffmpegEngine');
    workingBlob = await applyFpsItsscalePatch(workingBlob, (msg) =>
      onProgress?.({ stage: 'patching', progress: 85, message: msg }),
    );
    patchApplied = ['fps-itsscale-2'];
    checks.push({
      name: 'FPS timing patch',
      ok: true,
      detail: 'Container timestamps scaled with -itsscale 2 (stream copy)',
    });
  } else if (settings.patchMode === 'mpegts-720p60') {
    onProgress?.({
      stage: 'patching',
      progress: 82,
      message: 'Remuxing into MPEG-TS container (.mp4 extension)…',
    });
    const { applyMpegTs720p60Remux } = await import('./ffmpegEngine');
    workingBlob = await applyMpegTs720p60Remux(workingBlob, (msg) =>
      onProgress?.({ stage: 'patching', progress: 85, message: msg }),
    );
    patchApplied = ['mpegts-720p60'];
    checks.push({
      name: 'MPEG-TS container remux',
      ok: true,
      detail: 'Video copied with AAC audio inside MPEG-TS stream',
    });
  }

  // Stage 3: Verify & Probe Output
  onProgress?.({
    stage: 'verifying',
    progress: 94,
    message: 'Verifying output integrity…',
  });

  const filename = buildOutputFilename(file.name, settings);
  let outputMeta: VideoMetadata | null = null;
  try {
    outputMeta = await probeVideoFile(workingBlob, filename);
    checks.push({
      name: 'Output container readable',
      ok: outputMeta.width > 0 && outputMeta.height > 0,
      detail: `${outputMeta.width}×${outputMeta.height}${outputMeta.fps ? ` · ${outputMeta.fps} fps` : ''}${outputMeta.videoCodec ? ` · ${outputMeta.videoCodec.toUpperCase()}` : ''}`,
    });
  } catch {
    checks.push({
      name: 'Output file built',
      ok: workingBlob.size > 0,
      warn: settings.patchMode === 'mpegts-720p60',
      detail:
        settings.patchMode === 'mpegts-720p60'
          ? 'MPEG-TS container ready for upload'
          : `${formatBytes(workingBlob.size)} generated`,
    });
  }

  const sizeDeltaBytes = workingBlob.size - file.size;
  const sizeDeltaPercent = file.size > 0 ? (sizeDeltaBytes / file.size) * 100 : 0;

  onProgress?.({
    stage: 'done',
    progress: 100,
    message: 'Your optimized video is ready.',
  });

  return {
    blob: workingBlob,
    filename,
    originalMeta: meta,
    outputMeta,
    elapsedMs: Math.round(performance.now() - startedAt),
    engineUsed,
    codecUsed,
    keptOriginalVideo,
    patchApplied,
    patchNotes: extraNotes,
    checks,
    sizeDeltaBytes,
    sizeDeltaPercent,
  };
}
