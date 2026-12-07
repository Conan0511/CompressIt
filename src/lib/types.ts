export type OptimizationPresetId =
  | 'tiktok-ultra-max'
  | 'tiktok-super-hd'
  | 'tiktok-smart'
  | 'tiktok-antilag'
  | 'tiktok-4k'
  | 'general-compact'
  | 'custom';

export type ContainerPatchMode =
  | 'silent-tail'
  | 'oqm-reference'
  | 'fps-itsscale'
  | 'mpegts-720p60'
  | 'none';

export type VideoCodecChoice = 'auto' | 'avc' | 'hevc';

export type ResolutionCap = 'source' | '2160' | '1080' | '720';

export type FpsCap = 'source' | '60' | '30';

export type FpsBoostMode = 'off' | 'dup-60' | 'blend-60' | 'optical-flow-60';

export type AudioBitrateChoice = 128 | 192 | 256;

export type ExecutionTarget = 'local' | 'cloud';

export interface CloudWorkerHealth {
  ok: boolean;
  url: string;
  gpu: boolean;
  gpuName: string;
  nvenc: boolean;
  nvencTier?: 'hq' | 'hq-compat' | 'standard' | 'none';
  rife: boolean;
  maxUploadMb: number;
  latencyMs: number;
  error?: string;
}

export interface HardwareCapabilities {
  webCodecs: boolean;
  avcHardware: boolean;
  hevcHardware: boolean;
}

export interface VideoMetadata {
  name: string;
  size: number;
  mimeType: string;
  duration: number; // seconds
  width: number;
  height: number;
  fps: number | null;
  videoBitrate: number | null; // bps
  containerBitrate: number | null; // bps
  videoCodec: string | null;
  audioCodec: string | null;
  audioChannels: number | null;
  audioSampleRate: number | null;
  hasAudio: boolean;
  isHdr: boolean;
  colorTransfer: string | null;
  colorPrimaries: string | null;
  formatName: string | null;
}

export interface CompressSettings {
  preset: OptimizationPresetId;
  reencode: boolean;
  skipIfAlreadyOptimal: boolean;
  keepSmallerOriginal: boolean;
  resolutionCap: ResolutionCap;
  fpsCap: FpsCap;
  fpsBoost: FpsBoostMode;
  codec: VideoCodecChoice;
  /** Target video bitrate in Mbps when bitrateMode is 'manual' */
  manualBitrateMbps: number;
  /** Target total file size in MB when bitrateMode is 'target-size' */
  targetSizeMb: number;
  bitrateMode: 'ultra-crf' | 'smart' | 'vbv-7m' | 'manual' | 'target-size';
  audioBitrateKbps: AudioBitrateChoice;
  enhanceQuality: boolean;
  forceHdrTonemap: boolean;
  preferFfmpeg: boolean;
  patchMode: ContainerPatchMode;
}

export interface PlanStep {
  id: string;
  label: string;
  detail: string;
  engine: 'webcodecs' | 'ffmpeg' | 'cloud' | 'mp4-patch' | 'skip';
}

export interface PipelinePlan {
  willReencode: boolean;
  skipReason: string | null;
  primaryEngine: 'webcodecs' | 'ffmpeg' | 'cloud' | 'none';
  resolvedCodec: 'avc' | 'hevc' | 'copy';
  targetWidth: number;
  targetHeight: number;
  willDownscale: boolean;
  willUpscale: boolean;
  willEnhance: boolean;
  willBoostFps: boolean;
  willTonemapHdr: boolean;
  targetVideoBitrateBps: number | null;
  estimatedOutputBytes: number;
  warnings: string[];
  steps: PlanStep[];
}

export interface ProgressUpdate {
  stage: 'probing' | 'encoding' | 'fallback' | 'patching' | 'verifying' | 'done';
  message: string;
  progress: number; // 0 to 100
  detail?: string;
}

export interface VerificationCheck {
  name: string;
  ok: boolean;
  warn?: boolean;
  detail: string;
}

export interface ProcessResult {
  blob: Blob;
  filename: string;
  originalMeta: VideoMetadata;
  outputMeta: VideoMetadata | null;
  elapsedMs: number;
  engineUsed: 'webcodecs' | 'ffmpeg' | 'cloud' | 'passthrough';
  codecUsed: string;
  keptOriginalVideo: boolean;
  patchApplied: string[];
  patchNotes: string[];
  checks: VerificationCheck[];
  sizeDeltaBytes: number;
  sizeDeltaPercent: number;
}
