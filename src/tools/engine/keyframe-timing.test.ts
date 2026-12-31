import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { addKeyframeAnimation, type Keyframe } from './editing.js';

const dir = mkdtempSync(join(tmpdir(), 'keyframe-timing-'));
const keyframes: Keyframe[] = [{ time: 0, scale: 1 }, { time: 2, scale: 2 }];

function seconds(file: string, stream: 'v' | 'a'): number {
  return Number(execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', stream, '-show_entries', 'stream=duration', '-of', 'csv=p=0', file,
  ], { encoding: 'utf8' }).trim());
}

describe('addKeyframeAnimation keeps the timing of the input', () => {
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it.each(['24', '30000/1001', '30', '60'])('at %s frames per second', async (rate) => {
    const inputPath = join(dir, `in-${rate.replace('/', '-')}.mp4`);
    const outputPath = join(dir, `out-${rate.replace('/', '-')}.mp4`);
    execFileSync('ffmpeg', [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', `testsrc=s=160x90:d=2:r=${rate}`,
      '-f', 'lavfi', '-i', 'sine=d=2',
      '-pix_fmt', 'yuv420p', '-shortest', inputPath,
    ]);
    await addKeyframeAnimation({ inputPath, outputPath, keyframes });
    expect(seconds(outputPath, 'v')).toBeCloseTo(seconds(inputPath, 'v'), 1);
    expect(seconds(outputPath, 'a')).toBeCloseTo(seconds(inputPath, 'a'), 1);
  });

  it('refuses a still image instead of writing an empty file', async () => {
    const inputPath = join(dir, 'still.png');
    const outputPath = join(dir, 'still.mp4');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=s=160x90:d=1:r=1', '-frames:v', '1', inputPath]);
    await expect(addKeyframeAnimation({ inputPath, outputPath, keyframes })).rejects.toThrow(/no duration/);
    expect(existsSync(outputPath)).toBe(false);
  });
});
