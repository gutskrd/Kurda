import { describe, expect, it } from 'vitest';
import {
  CHEST_FOOT,
  CHEST_GLINT,
  CHEST_HOP_BLOOM,
  CHEST_HOP_BLOOM_SIZE,
  CHEST_HOP_LID,
  CHEST_HOP_LIGHT,
  CHEST_HOP_RAYS,
  CHEST_HOP_RAYS_REACH,
  CHEST_HOP_SEAM,
  CHEST_KNOCK,
  CHEST_LID_AJAR,
  chestDrawing,
  chestHopAt,
  chestKnockPose,
  chestLidAway,
  chestLidRise,
  type ChestPose,
} from '@kurda/shared';

/*
 * The page plays the chest's knock and seam light from keyframes written into quests.css, so they are checked here
 * against the shared timing the phone reads, along with the points the parts turn about. The stylesheet is read from
 * disk, since an imported stylesheet arrives empty in tests.
 */
interface FileSystem {
  readFileSync(file: URL, encoding: 'utf8'): string;
}
const fileSystem = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ fileSystem)) as FileSystem;
// beside this file, wherever the suite is run from
const here = import.meta.url;
const css = readFileSync(new URL('quests.css', here), 'utf8');

/** A keyframes rule's frames: each percentage with the declarations under it. */
function keyframes(name: string): { at: number; body: string }[] {
  const start = css.indexOf(`@keyframes ${name} {`);
  expect(start, name).toBeGreaterThanOrEqual(0);
  let depth = 0;
  let end = start;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) {
      end = i;
      break;
    }
  }
  const block = css.slice(css.indexOf('{', start) + 1, end);
  return [...block.matchAll(/([\d.%,\s]+)\{([^}]*)\}/g)].flatMap((m) =>
    m[1]!
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => ({ at: Math.round(Number.parseFloat(p) * 10) / 1000, body: m[2]!.trim() })),
  );
}
const number = (body: string, pattern: RegExp): number => Number.parseFloat(pattern.exec(body)?.[1] ?? 'NaN');

/** A frame's transform matches a shared pose: moved, turned, sheared and stretched about the hinge, or left alone. */
function expectPose(body: string, pose: ChestPose): void {
  if (pose.x === 0 && pose.y === 0 && pose.rotate === 0 && pose.skew === 0 && pose.scaleX === 1 && pose.scaleY === 1) {
    expect(body).toContain('transform: none;');
    return;
  }
  expect(number(body, /translate\((-?[\d.]+)px,/)).toBeCloseTo(pose.x, 2);
  expect(number(body, /translate\(-?[\d.]+px,\s*(-?[\d.]+)px\)/)).toBeCloseTo(pose.y, 2);
  expect(number(body, /rotate\((-?[\d.]+)deg\)/)).toBeCloseTo(pose.rotate, 2);
  expect(number(body, /skewX\((-?[\d.]+)deg\)/)).toBeCloseTo(pose.skew, 2);
  expect(number(body, /scale\(([\d.]+),/)).toBeCloseTo(pose.scaleX, 2);
  expect(number(body, /scale\([\d.]+,\s*([\d.]+)\)/)).toBeCloseTo(pose.scaleY, 2);
}

describe('the chest’s motion on the page', () => {
  it('knocks frame for frame as the shared knock: the lid’s lift, the seam’s light and the box’s squat', () => {
    const lid = keyframes('chest-knock-lid');
    const seam = keyframes('chest-knock-seam');
    const body = keyframes('chest-knock-body');
    for (const frames of [lid, seam, body]) expect(frames.map((f) => f.at)).toEqual(CHEST_KNOCK.map((f) => f.at).map((at) => Math.round(at * 1000) / 1000));
    CHEST_KNOCK.forEach((f, i) => {
      expectPose(lid[i]!.body, chestKnockPose(f.lid));
      expect(number(seam[i]!.body, /opacity:\s*([\d.]+)/)).toBeCloseTo(f.seam, 2);
      const b = body[i]!.body;
      if (f.wide === 1 && f.tall === 1) expect(b).toBe('transform: none;');
      else {
        expect(number(b, /scale\(([\d.]+),/)).toBeCloseTo(f.wide, 3);
        expect(number(b, /scale\([\d.]+,\s*([\d.]+)\)/)).toBeCloseTo(f.tall, 3);
      }
    });
  });

  it('lights the seam through the opening as the shared hop does', () => {
    const frames = keyframes('chest-hop-seam');
    for (const [at, value] of CHEST_HOP_SEAM) {
      const frame = frames.find((f) => Math.abs(f.at - at) < 0.001);
      expect(frame, `${at}`).toBeDefined();
      expect(number(frame!.body, /opacity:\s*([\d.]+)/)).toBeCloseTo(value, 2);
    }
  });

  it('opens as the shared hop does: the light in the gap, the shafts leaking then shooting up, and the bloom’s flash', () => {
    const at = (name: string, share: number): string => {
      const frame = keyframes(name).find((f) => Math.abs(f.at - share) < 0.001);
      expect(frame, `${name} at ${share}`).toBeDefined();
      return frame!.body;
    };
    for (const [share, value] of CHEST_HOP_LIGHT) expect(number(at('chest-light-in', share), /opacity:\s*([\d.]+)/)).toBeCloseTo(value, 2);
    for (const [share, value] of CHEST_HOP_RAYS) expect(number(at('chest-rays-in', share), /opacity:\s*([\d.]+)/)).toBeCloseTo(value, 2);
    for (const [share, value] of CHEST_HOP_RAYS_REACH) expect(number(at('chest-rays-reach', share), /scale\(([\d.]+)\)/)).toBeCloseTo(value, 3);
    for (const [share] of [...CHEST_HOP_BLOOM, ...CHEST_HOP_BLOOM_SIZE]) {
      const body = at('chest-bloom', share);
      expect(number(body, /opacity:\s*([\d.]+)/)).toBeCloseTo(chestHopAt(CHEST_HOP_BLOOM, share), 2);
      expect(number(body, /scale\(([\d.]+)\)/)).toBeCloseTo(chestHopAt(CHEST_HOP_BLOOM_SIZE, share), 2);
    }
    // the shut lid lifts ajar and swings on as the lid's curve rises, and the open one stands up off the hinge
    const away = keyframes('chest-lid-away');
    expect(away.some((f) => Math.abs(chestHopAt(CHEST_HOP_LID, f.at) - CHEST_LID_AJAR.at) < 0.001)).toBe(true);
    for (const frame of away) {
      const { pose, opacity } = chestLidAway(chestHopAt(CHEST_HOP_LID, frame.at));
      expectPose(frame.body, pose);
      expect(number(frame.body, /opacity:\s*([\d.]+)/)).toBeCloseTo(opacity, 2);
    }
    // (the stylesheet's shares are rounded, so these frames are read a hair off where they were written)
    for (const frame of keyframes('chest-lid-land')) {
      const { opacity, tall, lean } = chestLidRise(chestHopAt(CHEST_HOP_LID, frame.at));
      expect(number(frame.body, /opacity:\s*([\d.]+)/)).toBeCloseTo(opacity, 1);
      if (frame.body.includes('none')) expect(tall).toBeCloseTo(1, 1);
      else expect(number(frame.body, /scale\(1,\s*([\d.]+)\)/)).toBeCloseTo(tall, 1);
      expect(Number.isNaN(number(frame.body, /rotate\((-?[\d.]+)deg\)/)) ? 0 : number(frame.body, /rotate\((-?[\d.]+)deg\)/)).toBeCloseTo(lean, 1);
    }
  });

  it('turns the lid about the drawing’s hinge, grows the light from its mouth, squats the box on its foot and runs the glint over the lock', () => {
    const { hinge, mouth } = chestDrawing('rare');
    expect(css).toContain(`transform-origin: ${hinge[0]}px ${hinge[1]}px;`);
    expect(css).toContain(`transform-origin: ${mouth[0]}px ${mouth[1]}px;`);
    expect(css).toContain(`transform-origin: ${CHEST_FOOT[0]}px ${CHEST_FOOT[1]}px;`);
    expect(css).toContain(`transform: translate(${CHEST_GLINT.from}px, ${CHEST_GLINT.y}px) rotate(24deg);`);
    expect(css).toContain(`transform: translate(${CHEST_GLINT.to}px, ${CHEST_GLINT.y}px) rotate(24deg);`);
  });
});
