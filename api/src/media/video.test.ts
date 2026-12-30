/** Real files through the real program, made here with it: what a phone records, and what is no video a phone plays. */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { videoTool } from './video.js';

const here = spawnSync('ffmpeg', ['-version']).status === 0;

describe.skipIf(!here)('a video’s file', { timeout: 30_000 }, () => {
  let folder: string;
  let made = 0;
  beforeAll(() => { folder = mkdtempSync(join(tmpdir(), 'video-test-')); });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  /** A moving picture with a tone under it, with a place and a phone's name in the file as a phone writes them. */
  function record(opts: { seconds?: number; size?: string; codec?: string; args?: string[]; type?: 'mp4' | 'mov' | 'webm' } = {}): Buffer {
    const { seconds = 2, size = '360x640', codec = 'libx264', args = [], type = 'mov' } = opts;
    const file = join(folder, `${++made}.${type}`);
    execFileSync('ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=15:duration=${seconds}`, '-f', 'lavfi', '-i', `sine=duration=${seconds}`,
      '-c:v', codec, ...(codec === 'libx264' ? ['-preset', 'ultrafast'] : []), '-pix_fmt', 'yuv420p', '-c:a', type === 'webm' ? 'libopus' : 'aac', '-metadata', 'location=+37.8667+042.0333/', '-metadata', 'model=Pocket 9', '-movflags', 'use_metadata_tags',
      ...args, '-y', file,
    ]);
    return readFileSync(file);
  }
  const clean = async (raw: Buffer) => {
    const out = await videoTool.clean(raw, 15);
    if (!out.ok) throw new Error(out.problem);
    return out;
  };

  it('is copied with nothing in it but its pictures and sound, ready to be played as it loads', async () => {
    const raw = record();
    expect(raw.includes('Pocket 9') && raw.includes('+37.8667')).toBe(true);
    const out = await clean(raw);
    expect([out.width, out.height]).toEqual([360, 640]);
    expect(out.ms).toBeGreaterThan(1_900);
    expect(out.ms).toBeLessThan(2_200);
    expect(out.bytes.includes('Pocket 9') || out.bytes.includes('+37.8667')).toBe(false);
    expect(out.bytes.indexOf('moov')).toBeLessThan(out.bytes.indexOf('mdat'));
  });

  /** What is in a file, as `codec/name` of each part. */
  const inside = (bytes: Buffer): string[] => {
    const file = join(folder, `${++made}.mp4`);
    writeFileSync(file, bytes);
    return execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,codec_tag_string', '-of', 'csv=p=0', file]).toString().trim().split('\n').map((line) => line.replace(',', '/'));
  };

  it('keeps the newer pictures some phones write, under the name an iPhone plays them by', async () => {
    const out = await clean(record({ seconds: 1, codec: 'libx265', type: 'mp4', args: ['-x265-params', 'log-level=none', '-tag:v', 'hev1'] }));
    expect(inside(out.bytes)).toEqual(['hevc/hvc1', 'aac/mp4a']);
    const { checked } = await videoTool.frames(out.bytes, out.ms, 2);
    expect(checked).toHaveLength(2);
  });

  it('turns the sounds some Android phones record into the one every phone plays, without touching the pictures', async () => {
    // a second of a telephone's sound: fifty frames of silence at its highest rate
    const telephone = join(folder, 'telephone.amr');
    writeFileSync(telephone, Buffer.concat([Buffer.from('#!AMR\n'), ...Array.from({ length: 50 }, () => Buffer.concat([Buffer.from([0x3c]), Buffer.alloc(31)]))]));
    const pictures = join(folder, 'pictures.mp4');
    writeFileSync(pictures, record({ seconds: 1, type: 'mp4', args: ['-an'] }));
    const android = join(folder, 'android.mp4');
    execFileSync('ffmpeg', ['-v', 'error', '-i', pictures, '-i', telephone, '-map', '0:v', '-map', '1:a', '-c', 'copy', '-f', '3gp', '-y', android]);
    expect(inside(readFileSync(android))).toEqual(['h264/avc1', 'amr_nb/samr']);

    for (const raw of [readFileSync(android), record({ seconds: 1, type: 'mp4', args: ['-c:a', 'libopus'] })]) {
      const out = await clean(raw);
      expect(inside(out.bytes)).toEqual(['h264/avc1', 'aac/mp4a']);
      expect(out.ms).toBeGreaterThan(900);
      expect(out.ms).toBeLessThan(1_200);
    }
    expect(inside((await clean(readFileSync(pictures))).bytes)).toEqual(['h264/avc1']);
  });

  it('says for the log what was in a file it refuses', async () => {
    expect(await videoTool.clean(record({ seconds: 1, codec: 'mpeg4' }), 15)).toEqual({ ok: false, problem: 'unreadable', found: expect.stringMatching(/^mpeg4 \+ aac, 360x640, 1(\.\d+)? s$/) });
  });

  it('gives its first picture and the ones to check, upright as it is played', async () => {
    const flat = join(folder, 'flat.mov');
    writeFileSync(flat, record({ size: '640x360' }));
    const turned = join(folder, 'turned.mov');
    execFileSync('ffmpeg', ['-v', 'error', '-display_rotation', '90', '-i', flat, '-c', 'copy', '-y', turned]);
    const out = await clean(readFileSync(turned));
    expect([out.width, out.height]).toEqual([360, 640]);
    const { first, checked } = await videoTool.frames(out.bytes, out.ms, 10);
    expect(checked).toHaveLength(10);
    for (const picture of [first, checked[0]!, checked[9]!]) {
      const { format, width, height } = await sharp(picture).metadata();
      expect(format).toBe('jpeg');
      expect(height).toBeGreaterThan(width);
    }
    expect(checked[0]!.equals(checked[9]!)).toBe(false);
  });

  it('gives pictures in the very colours it is played in, whether or not it says how they are written', async () => {
    for (const said of [[], ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']]) {
      const file = join(folder, `${++made}.mov`);
      execFileSync('ffmpeg', [
        '-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x7CC46B:size=360x640:rate=15:duration=1,format=rgb24', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
        '-c:v', 'libx264', '-qp', '4', ...said, '-y', file,
      ]);
      const { first, checked } = await videoTool.frames(readFileSync(file), 1_000, 2);
      for (const picture of [first, checked[0]!]) {
        const { channels } = await sharp(picture).stats();
        [0x7c, 0xc4, 0x6b].forEach((want, i) => expect(Math.abs(channels[i]!.mean - want)).toBeLessThan(4));
      }
    }
  });

  it('is refused when it is too long, too large, or no video a phone plays', async () => {
    const problem = async (raw: Buffer) => { const out = await videoTool.clean(raw, 1); return out.ok ? null : out.problem; };
    expect(await problem(record({ seconds: 3 }))).toBe('too-long');
    expect(await problem(record({ seconds: 1, size: '2560x1440' }))).toBe('too-large');
    expect(await problem(record({ seconds: 1, codec: 'mpeg4' }))).toBe('unreadable');
    expect(await problem(record({ seconds: 1, codec: 'libvpx', type: 'webm' }))).toBe('unreadable');
    expect(await problem(record({ seconds: 1 }).subarray(0, 4_000))).toBe('unreadable');
    expect(await problem(Buffer.from('#EXTM3U\nfile:///etc/passwd\n'))).toBe('unreadable');
  });

  it('is read one at a time, and what somebody waits for goes before the rest', async () => {
    const { bytes, ms } = await clean(record());
    const order: string[] = [];
    const as = (name: string) => () => void order.push(name);
    await Promise.all([
      videoTool.frames(bytes, ms, 2).then(as('running')),
      videoTool.frames(bytes, ms, 2).then(as('later')),
      videoTool.clean(bytes, 15).then(as('soon')),
    ]);
    expect(order).toEqual(['running', 'soon', 'later']);
  });
});
