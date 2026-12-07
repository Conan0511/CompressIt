import { describe, expect, it } from 'vitest';
import {
  buildPipelinePlan,
  computePixelAreaBitrateCap,
  computeTargetDimensions,
  computeTargetVideoBitrateBps,
  createSettingsForPreset,
} from '../planner';
import type { HardwareCapabilities, VideoMetadata } from '../types';

const BASE_META: VideoMetadata = {
  name: 'edit_1080p60.mp4',
  size: 25_000_000, // 25 MB
  mimeType: 'video/mp4',
  duration: 20, // 10 Mbps container bitrate
  width: 1080,
  height: 1920,
  fps: 60,
  videoBitrate: 9_800_000,
  containerBitrate: 10_000_000,
  videoCodec: 'avc',
  audioCodec: 'aac',
  audioChannels: 2,
  audioSampleRate: 48_000,
  hasAudio: true,
  isHdr: false,
  colorTransfer: 'bt709',
  colorPrimaries: 'bt709',
  formatName: 'MP4',
};

const GPU_CAPS: HardwareCapabilities = {
  webCodecs: true,
  avcHardware: true,
  hevcHardware: true,
};

describe('computePixelAreaBitrateCap', () => {
  it('caps 1080x1920 vertical TikTok video at 3.8 Mbps', () => {
    expect(computePixelAreaBitrateCap(1080, 1920)).toBe(3_800_000);
  });

  it('caps 720x1280 at 2.3 Mbps and 4K at 9.0 Mbps', () => {
    expect(computePixelAreaBitrateCap(720, 1280)).toBe(2_300_000);
    expect(computePixelAreaBitrateCap(2160, 3840)).toBe(9_000_000);
  });
});

describe('computeTargetDimensions', () => {
  it('downscales 4K vertical video cleanly to 1080x1920', () => {
    const res = computeTargetDimensions(2160, 3840, '1080');
    expect(res).toEqual({ width: 1080, height: 1920, downscaled: true, upscaled: false });
  });

  it('never upscales smaller 720p video by default, but upscales to 1080p when HD Enhance is enabled', () => {
    const normal = computeTargetDimensions(720, 1280, '1080', false);
    expect(normal).toEqual({ width: 720, height: 1280, downscaled: false, upscaled: false });

    const enhanced = computeTargetDimensions(720, 1280, '1080', true);
    expect(enhanced).toEqual({ width: 1080, height: 1920, downscaled: false, upscaled: true });
  });
});

describe('computeTargetVideoBitrateBps & buildPipelinePlan', () => {
  it('TikTok Ultra Max runs HD Clarity Enhance by default, and preserves losslessly when enhanceQuality is toggled off', () => {
    const ultra = createSettingsForPreset('tiktok-ultra-max');

    // 1. Default Ultra Max has HD Clarity Enhance ON -> runs on GPU WebCodecs + WebGL2
    const highBitrate60: VideoMetadata = {
      ...BASE_META,
      size: 55_000_000,
      videoBitrate: 22_000_000,
      containerBitrate: 22_500_000,
    };
    const enhancePlan = buildPipelinePlan(highBitrate60, ultra, GPU_CAPS);
    expect(enhancePlan.willReencode).toBe(true);
    expect(enhancePlan.willEnhance).toBe(true);
    expect(enhancePlan.primaryEngine).toBe('webcodecs');

    // 1b. With HD Clarity Enhance OFF -> 100% lossless copy, no lag cap
    const losslessPlan = buildPipelinePlan(
      highBitrate60,
      { ...ultra, enhanceQuality: false },
      GPU_CAPS,
    );
    expect(losslessPlan.willReencode).toBe(false);
    expect(losslessPlan.willBoostFps).toBe(false);
    expect(losslessPlan.warnings).toHaveLength(0);

    // 2. 30fps video -> automatically upgrades to GPU 60fps Frame Blend on WebCodecs + WebGL2
    const clip30: VideoMetadata = { ...BASE_META, fps: 30 };
    const boostPlan = buildPipelinePlan(clip30, ultra, GPU_CAPS);
    expect(boostPlan.willReencode).toBe(true);
    expect(boostPlan.willBoostFps).toBe(true);
    expect(boostPlan.primaryEngine).toBe('webcodecs');
    expect(boostPlan.targetVideoBitrateBps).toBeGreaterThanOrEqual(16_000_000);

    // 3. HDR 60fps video -> automatically enables Hable HDR tonemapping at CRF 16
    const hdrClip: VideoMetadata = {
      ...BASE_META,
      isHdr: true,
      colorTransfer: 'pq',
      colorPrimaries: 'bt2020',
    };
    const hdrPlan = buildPipelinePlan(hdrClip, ultra, GPU_CAPS);
    expect(hdrPlan.willReencode).toBe(true);
    expect(hdrPlan.willTonemapHdr).toBe(true);
    expect(hdrPlan.primaryEngine).toBe('ffmpeg');
    expect(hdrPlan.warnings).toHaveLength(0);
  });

  it('targets crisp 8.5 Mbps H.264 1080p60 with Silent-Tail for TikTok Super HD and skips clean <=8.5 Mbps MP4s', () => {
    const settings = createSettingsForPreset('tiktok-super-hd');
    const highBitratePlan = buildPipelinePlan(BASE_META, settings, GPU_CAPS);
    expect(highBitratePlan.willReencode).toBe(true);
    expect(highBitratePlan.resolvedCodec).toBe('avc');
    expect(highBitratePlan.targetVideoBitrateBps).toBe(8_500_000);

    const clean1080p60: VideoMetadata = {
      ...BASE_META,
      size: 18_000_000,
      videoBitrate: 7_500_000,
      containerBitrate: 7_800_000,
    };
    const passthroughPlan = buildPipelinePlan(clean1080p60, settings, GPU_CAPS);
    expect(passthroughPlan.willReencode).toBe(false);
    expect(passthroughPlan.skipReason).toBeTruthy();
  });

  it('uses 82% source bitrate capped at 3.8 Mbps for TikTok Smart Optimize', () => {
    const settings = createSettingsForPreset('tiktok-smart');
    const target = computeTargetVideoBitrateBps(BASE_META, settings, 1080, 1920);
    expect(target).toBe(3_800_000);

    const plan = buildPipelinePlan(BASE_META, settings, GPU_CAPS);
    expect(plan.willReencode).toBe(true);
    expect(plan.primaryEngine).toBe('webcodecs');
    expect(plan.resolvedCodec).toBe('hevc');
    expect(plan.steps.some((s) => s.id === 'patch')).toBe(true);
  });

  it('skips redundant re-encode when source MP4 is already below target bitrate', () => {
    const smallMeta: VideoMetadata = {
      ...BASE_META,
      size: 6_000_000,
      videoBitrate: 2_200_000,
      containerBitrate: 2_400_000,
    };
    const settings = createSettingsForPreset('tiktok-smart');
    // 82% of 2.2M = 1.804M, so with skipIfAlreadyOptimal on manual 3.8M it skips
    settings.bitrateMode = 'manual';
    settings.manualBitrateMbps = 3.8;
    const plan = buildPipelinePlan(smallMeta, settings, GPU_CAPS);
    expect(plan.willReencode).toBe(false);
    expect(plan.skipReason).toBeTruthy();
  });

  it('routes Anti-Lag SDR to FFmpeg.wasm with 7 Mbps VBV and HDR tonemap', () => {
    const hdrMeta: VideoMetadata = {
      ...BASE_META,
      isHdr: true,
      colorTransfer: 'pq',
      colorPrimaries: 'bt2020',
    };
    const settings = createSettingsForPreset('tiktok-antilag');
    const plan = buildPipelinePlan(hdrMeta, settings, GPU_CAPS);
    expect(plan.primaryEngine).toBe('ffmpeg');
    expect(plan.willTonemapHdr).toBe(true);
    expect(plan.targetVideoBitrateBps).toBe(7_000_000);
    expect(plan.warnings).toHaveLength(0);
  });

  it('warns when HDR source is used without HDR tonemapping enabled', () => {
    const hdrMeta: VideoMetadata = { ...BASE_META, isHdr: true, colorTransfer: 'hlg' };
    const settings = createSettingsForPreset('tiktok-smart');
    const plan = buildPipelinePlan(hdrMeta, settings, GPU_CAPS);
    expect(plan.warnings.some((w) => /HDR/i.test(w))).toBe(true);
  });

  it('calculates bitrate budget properly for target-size MB mode', () => {
    const settings = createSettingsForPreset('general-compact');
    settings.targetSizeMb = 8;
    const bps = computeTargetVideoBitrateBps(BASE_META, settings, 1080, 1920);
    // 8 MB over 20s * 0.94 minus 128k audio ≈ 3.02 Mbps
    expect(bps).toBeGreaterThan(2_800_000);
    expect(bps).toBeLessThan(3_300_000);
  });

  it('converts 30fps videos to 60fps via Smooth Blend, Optical Flow, or Instant GPU Doubler', () => {
    const meta30: VideoMetadata = {
      ...BASE_META,
      fps: 30,
      videoBitrate: 5_000_000,
      containerBitrate: 5_200_000,
    };

    const blendSettings = createSettingsForPreset('tiktok-super-hd');
    blendSettings.fpsBoost = 'blend-60';
    const blendPlan = buildPipelinePlan(meta30, blendSettings, GPU_CAPS);
    expect(blendPlan.willBoostFps).toBe(true);
    expect(blendPlan.willReencode).toBe(true);
    expect(blendPlan.primaryEngine).toBe('webcodecs');
    expect(blendPlan.steps.some((s) => s.id === 'fps-boost')).toBe(true);

    const flowSettings = createSettingsForPreset('tiktok-super-hd');
    flowSettings.fpsBoost = 'optical-flow-60';
    const flowPlan = buildPipelinePlan(meta30, flowSettings, GPU_CAPS);
    expect(flowPlan.willBoostFps).toBe(true);
    expect(flowPlan.primaryEngine).toBe('ffmpeg');

    const dupSettings = createSettingsForPreset('tiktok-super-hd');
    dupSettings.fpsBoost = 'dup-60';
    const dupPlan = buildPipelinePlan(meta30, dupSettings, GPU_CAPS);
    expect(dupPlan.willBoostFps).toBe(true);
    expect(dupPlan.primaryEngine).toBe('webcodecs');

    // Already 60fps source skips boost automatically
    const already60Plan = buildPipelinePlan(BASE_META, blendSettings, GPU_CAPS);
    expect(already60Plan.willBoostFps).toBe(false);
    expect(already60Plan.warnings.some((w) => /Already|already/i.test(w))).toBe(true);
  });

  it('routes encoding to Cloud GPU when connected, while keeping lossless passthrough local', () => {
    const cloudHealth = {
      ok: true,
      url: 'https://demo.trycloudflare.com',
      gpu: true,
      gpuName: 'Tesla T4',
      nvenc: true,
      rife: false,
      maxUploadMb: 400,
      latencyMs: 38,
    };

    const ultra = createSettingsForPreset('tiktok-ultra-max');

    // 30fps clip needs re-encoding -> routed to Cloud GPU (Tesla T4 NVENC)
    const clip30: VideoMetadata = { ...BASE_META, fps: 30 };
    const cloudPlan = buildPipelinePlan(clip30, ultra, GPU_CAPS, 'cloud', cloudHealth);
    expect(cloudPlan.primaryEngine).toBe('cloud');
    expect(cloudPlan.steps.some((s) => s.engine === 'cloud')).toBe(true);

    // Already clean 1080p60 SDR MP4 with enhanceQuality OFF -> stays local lossless passthrough
    const losslessPlan = buildPipelinePlan(
      BASE_META,
      { ...ultra, enhanceQuality: false },
      GPU_CAPS,
      'cloud',
      cloudHealth,
    );
    expect(losslessPlan.willReencode).toBe(false);
    expect(losslessPlan.primaryEngine).toBe('none');

    // Colab Pro L4 with NVENC HQ + RIFE AI shows upgraded step labels for Optical Flow 60 FPS
    const l4Health = {
      ...cloudHealth,
      gpuName: 'NVIDIA L4',
      nvencTier: 'hq' as const,
      rife: true,
    };
    const l4Plan = buildPipelinePlan(
      clip30,
      { ...ultra, fpsBoost: 'optical-flow-60' },
      GPU_CAPS,
      'cloud',
      l4Health,
    );
    expect(l4Plan.primaryEngine).toBe('cloud');
    expect(l4Plan.steps.some((s) => /RIFE AI GPU/.test(s.label))).toBe(true);
    expect(l4Plan.steps.some((s) => /NVIDIA NVENC HQ/.test(s.label))).toBe(true);
  });
});
