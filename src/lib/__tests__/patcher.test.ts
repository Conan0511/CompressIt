import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PATCH, patchVideo } from '../patcher/oqmPatch';
import { silentTail } from '../patcher/silentTail';

function hasSystemFfmpeg(): boolean {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function createSampleMp4(): Uint8Array<ArrayBuffer> {
  const tmpFile = path.join(os.tmpdir(), `compressit_test_${Date.now()}.mp4`);
  try {
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'testsrc=duration=1.5:size=360x640:rate=60',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=1.5:sample_rate=48000',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'ultrafast',
        '-c:a',
        'aac',
        '-profile:a',
        'aac_low',
        '-ac',
        '2',
        '-ar',
        '48000',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        tmpFile,
      ],
      { stdio: 'ignore' },
    );
    const raw = fs.readFileSync(tmpFile);
    const out = new Uint8Array(new ArrayBuffer(raw.byteLength));
    out.set(raw);
    return out;
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
}

describe.skipIf(!hasSystemFfmpeg())('MP4 container patchers on real H.264/AAC MP4', () => {
  it('applies Silent-Tail patch cleanly and preserves original media', async () => {
    const mp4Bytes = createSampleMp4();
    const blob = new Blob([mp4Bytes], { type: 'video/mp4' });
    const res = await silentTail(blob);

    expect(res.blob.size).toBeGreaterThan(blob.size);
    expect(res.applied).toContain('silent-tail-v1');
    expect(res.checks.some((c) => c.ok && /Original media kept/i.test(c.name))).toBe(true);
  });

  it('applies OQM Reference patch cleanly with all lossless checks passing', async () => {
    const mp4Bytes = createSampleMp4();
    const blob = new Blob([mp4Bytes], { type: 'video/mp4' });
    const res = await patchVideo(blob, DEFAULT_PATCH);

    expect(res.blob.size).toBeGreaterThan(blob.size);
    expect(res.applied).toContain('faststart');
    expect(res.applied).toContain('decoy-audio');
    for (const check of res.checks) {
      expect(check.ok, `Check failed: ${check.name} (${check.detail})`).toBe(true);
    }
  });
});
