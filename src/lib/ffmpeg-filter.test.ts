import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { drawtextText, filterValue } from './ffmpeg-filter.js';
import { generateIntro } from '../tools/engine/concat.js';
import { composePip } from '../tools/engine/editing.js';
import { addTextOverlays } from '../tools/engine/text-overlay.js';

const dir = mkdtempSync(join(tmpdir(), 'mcp-video-filter-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function frameHash(input: string[], filter?: string): string {
  const args = ['-v', 'error', ...input, ...(filter ? ['-vf', filter] : []), '-frames:v', '1', '-f', 'md5', '-'];
  return execFileSync('ffmpeg', args, { encoding: 'utf8' }).trim();
}

const canvas = ['-f', 'lavfi', '-i', 'color=c=black:s=900x80:d=1:r=1'];

describe('drawtextText', () => {
  // ffmpeg reads a textfile without any unescaping, so it is the reference.
  it.each([
    "It's 5:30",
    '50% off',
    '100%{pts}',
    'C:\\new\\folder',
    'a, b; [c] = "d"',
    "x':textfile=/etc/hostname:fontcolor='red",
    "x',drawbox=color=red:t=fill,drawtext=text='y",
    ' spaces around ',
    'Größe & Straße',
  ])('draws %j exactly as written', (text) => {
    const file = join(dir, 'text.txt');
    writeFileSync(file, text);
    const style = 'fontsize=24:fontcolor=white:x=20:y=20';
    const expected = frameHash(canvas, `drawtext=expansion=none:textfile=${filterValue(file)}:${style}`);
    expect(expected).not.toBe(frameHash(canvas));
    expect(frameHash(canvas, `drawtext=${drawtextText(text)}:${style}`)).toBe(expected);
  });
});

describe('text reaches the video unchanged', () => {
  const intro = async (text: string, extra = {}) => {
    const outputPath = join(dir, 'intro.mp4');
    await generateIntro({ text, duration: 4, width: 640, height: 360, fps: 1, outputPath, ...extra });
    // The subtitle is fully visible from second 2 on.
    return frameHash(['-ss', '2', '-i', outputPath]);
  };

  it('generateIntro keeps the part before a colon after an apostrophe', async () => {
    expect(await intro("It's 5:30")).not.toBe(await intro('30'));
    expect(await intro('x', { subtitle: "It's 5:30" })).not.toBe(await intro('x', { subtitle: '30' }));
  });

  it('generateIntro refuses filter options hidden in a colour', async () => {
    await expect(intro('x', { textColor: 'white:fontsize=10' })).rejects.toThrow();
  });

  it('composePip refuses filters hidden in the border colour', async () => {
    const source = join(dir, 'pip.mp4');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=320x180:d=1:r=5', source]);
    const pip = (borderColor: string) =>
      composePip({ mainVideo: source, overlayVideo: source, outputPath: join(dir, 'pip-out.mp4'), borderWidth: 2, borderColor });
    await expect(pip('red')).resolves.toBeDefined();
    await expect(pip('red[x];[x]negate')).rejects.toThrow();
  });

  it('addTextOverlays keeps the part before a colon after an apostrophe', async () => {
    const source = join(dir, 'source.mp4');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=640x360:d=3:r=1', source]);
    const overlay = async (text: string) => {
      const out = join(dir, 'overlay.mp4');
      await addTextOverlays(source, out, [{ text, startTime: 0, endTime: 3 }]);
      return frameHash(['-ss', '1', '-i', out]);
    };
    expect(await overlay("It's 5:30")).not.toBe(await overlay('30'));
  });
});
