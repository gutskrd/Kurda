import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  lessonHeartDrawing,
  potionDrawing,
  type HeartArtBox,
  type HeartArtLayer,
  type LessonHeartPart,
  type PotionPart,
} from '@kurda/shared';
import { useSvgId } from '../gifts/useSvgId';
import { prefersReducedMotion } from '../lib/motion';
import './hearts.css';

/**
 * The lesson's glass hearts and the potions that fill them (shared art/hearts.ts), drawn and moved as on the phone.
 * As with the gift box (gifts/GiftBox.tsx), each part is its own small picture over one frame, so the browser moves
 * them by transform and opacity alone. Under reduced motion a change is a short crossfade. Decorative: the words
 * beside them say how many hearts there are.
 */

/** A heart breaking as a miss costs it, or filling again; `key` tells a new play from the one before. */
export interface HeartPlay {
  motion: 'break' | 'fill';
  key: number;
  delayMs: number;
}

/** How long a heart takes to break, and to fill. */
export const HEART_BREAK_MS = 600;
export const HEART_FILL_MS = 380;
/** How far apart hearts filling together start. */
export const HEART_FILL_STAGGER_MS = 180;
/** A crossfade's length under reduced motion. */
export const HEART_FADE_MS = 150;

/** How long the juice takes to go down as a potion is drunk, and how many steps it goes down in. */
export const DRINK_MS = 800;
const DRINK_STEPS = 8;
/** When the juice starts going down, once the flask has tipped back. */
const DRINK_SIP_AT_MS = 150;

const pct = (v: number, of: number): string => `${Math.round((v / of) * 100000) / 1000}%`;

/** Where a layer's box lies on the canvas, as shares of it, turning about `pivot`. */
function placeOf(box: HeartArtBox, view: number, pivot: readonly [number, number]): CSSProperties {
  const { x, y, w, h } = box;
  return {
    left: pct(x, view),
    top: pct(y, view),
    width: pct(w, view),
    height: pct(h, view),
    transformOrigin: `${pct(pivot[0] - x, w)} ${pct(pivot[1] - y, h)}`,
  };
}

/** A layer as its own picture, filling its box. */
function svgOf(layer: HeartArtLayer): string {
  const { x, y, w, h } = layer.box;
  return `<svg viewBox="${x} ${y} ${w} ${h}" width="100%" height="100%" focusable="false">${layer.markup}</svg>`;
}

const animate = (el: HTMLElement | null | undefined, keys: Keyframe[], timing: KeyframeAnimationOptions): Animation | null =>
  el && typeof el.animate === 'function' ? el.animate(keys, timing) : null;

/** Tipping apart with a little overshoot, as glass that snaps. */
const SNAP = 'cubic-bezier(0.25, 1.6, 0.5, 1)';
const FALL = 'cubic-bezier(0.5, 0, 0.75, 0)';
const POP = 'cubic-bezier(0.3, 1.5, 0.6, 1)';

/** The parts' moves for one play, `u` pixels to the drawing's unit; returns what is running so it can be stopped. */
function playHeart(play: HeartPlay, parts: Partial<Record<LessonHeartPart, HTMLElement | null>>, u: number): Animation[] {
  const reduced = prefersReducedMotion();
  const runs: Array<Animation | null> = [];
  const at = (duration: number, extra: KeyframeAnimationOptions = {}): KeyframeAnimationOptions => ({ duration, delay: play.delayMs, fill: 'backwards', ...extra });
  if (play.motion === 'break') {
    if (reduced) {
      runs.push(animate(parts.heart, [{ opacity: 1 }, { opacity: 0 }], at(HEART_FADE_MS, { easing: 'ease' })));
    } else {
      // The full heart gives way at once to its two halves, which tip apart about their lower tips and fall as they fade.
      runs.push(animate(parts.heart, [{ opacity: 1 }, { opacity: 0 }], at(40)));
      for (const [part, side] of [
        ['left', -1],
        ['right', 1],
      ] as const) {
        runs.push(
          animate(
            parts[part],
            [
              { offset: 0, opacity: 1, transform: 'translate(0, 0) rotate(0deg)', easing: SNAP },
              { offset: 0.45, opacity: 1, transform: `translate(${side * 3 * u}px, ${u}px) rotate(${side * 16}deg)`, easing: FALL },
              { offset: 1, opacity: 0, transform: `translate(${side * 7 * u}px, ${12 * u}px) rotate(${side * 26}deg)` },
            ],
            at(HEART_BREAK_MS),
          ),
        );
      }
      runs.push(
        animate(
          parts.shards,
          [
            { offset: 0, opacity: 0, transform: 'scale(0.5)' },
            { offset: 0.12, opacity: 1 },
            { offset: 1, opacity: 0, transform: 'scale(1.35)' },
          ],
          at(HEART_BREAK_MS - 80, { easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }),
        ),
      );
      runs.push(animate(parts.socket, [{ transform: 'scale(1)' }, { offset: 0.2, transform: 'scale(0.92)' }, { transform: 'scale(1)' }], at(HEART_BREAK_MS / 2, { easing: 'ease-out' })));
    }
  } else if (reduced) {
    runs.push(animate(parts.heart, [{ opacity: 0 }, { opacity: 1 }], at(HEART_FADE_MS, { easing: 'ease' })));
  } else {
    // A bloom behind the glass as it fills, and the heart popping in over it.
    runs.push(
      animate(
        parts.shine,
        [
          { offset: 0, opacity: 0, transform: 'scale(0.5)' },
          { offset: 0.3, opacity: 1, transform: 'scale(1.05)' },
          { offset: 1, opacity: 0, transform: 'scale(1.2)' },
        ],
        at(HEART_FILL_MS + 280, { easing: 'ease-out' }),
      ),
    );
    runs.push(
      animate(
        parts.heart,
        [
          { offset: 0, opacity: 0, transform: 'scale(0.7)', easing: POP },
          { offset: 0.6, opacity: 1, transform: 'scale(1.08)', easing: 'ease-out' },
          { offset: 1, opacity: 1, transform: 'scale(1)' },
        ],
        at(HEART_FILL_MS),
      ),
    );
  }
  return runs.filter((r): r is Animation => r !== null);
}

/** Back to front: the bloom sits behind the glass, the chips in front. */
const HEART_ORDER: readonly LessonHeartPart[] = ['shine', 'socket', 'heart', 'left', 'right', 'shards'];

/** One lesson heart: the glass socket, full or empty, breaking or filling as `play` says. */
export function LessonHeart({ full, size, play = null }: { full: boolean; size: number; play?: HeartPlay | null }): React.JSX.Element {
  const id = useSvgId('lh');
  const drawing = useMemo(() => lessonHeartDrawing({ size, idPrefix: id }), [size, id]);
  const parts = useRef<Partial<Record<LessonHeartPart, HTMLElement | null>>>({});
  const view = drawing.view.w;

  // Before the first paint, so a heart about to fill is never seen full for a frame.
  useLayoutEffect(() => {
    if (!play) return;
    const runs = playHeart(play, parts.current, size / view);
    return () => runs.forEach((r) => r.cancel());
  }, [play, size, view]);

  const rest = (part: LessonHeartPart): number => (part === 'socket' || (part === 'heart' && full) ? 1 : 0);
  return (
    <span className={`heart-art${full ? ' is-full' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      {HEART_ORDER.map((part) => (
        <span
          key={part}
          className="heart-art-part"
          data-part={part}
          ref={(el) => void (parts.current[part] = el)}
          style={{ ...placeOf(drawing.layers[part].box, view, drawing.pivots[part]), opacity: rest(part) }}
          dangerouslySetInnerHTML={{ __html: svgOf(drawing.layers[part]) }}
        />
      ))}
    </span>
  );
}

/** The levels the juice steps down through as a potion is drunk, full to empty. */
const DRINK_LEVELS: readonly number[] = Array.from({ length: DRINK_STEPS }, (_, i) => 1 - i / (DRINK_STEPS - 1));

/** The flask's parts that tip back together as it is drunk; the glow stays where it is. */
const FLASK_PARTS: readonly PotionPart[] = ['back', 'liquid', 'front', 'cork', 'tag', 'bubbles'];

/**
 * The potion: a round corked flask of the hearts' juice. `drinking` plays it being drunk once: the flask tips back
 * about its foot, the cork pops off, and the juice goes down to nothing with its bubbles rising.
 */
export function PotionArt({ size, drinking = false }: { size: number; drinking?: boolean }): React.JSX.Element {
  const id = useSvgId('po');
  const [level, setLevel] = useState(1);
  const drawing = useMemo(() => potionDrawing({ size, level, idPrefix: id }), [size, level, id]);
  const parts = useRef<Partial<Record<PotionPart | 'flask', HTMLElement | null>>>({});
  const view = drawing.view.w;
  const unit = size / view;
  const pivots = drawing.pivots;

  // The juice steps down a level at a time, each a fresh drawing; under reduced motion it is simply gone, as the
  // flask fades through.
  useEffect(() => {
    if (!drinking) return;
    if (prefersReducedMotion()) {
      const id = window.setTimeout(() => setLevel(0), HEART_FADE_MS);
      return () => window.clearTimeout(id);
    }
    const ids = DRINK_LEVELS.slice(1).map((l, i) => window.setTimeout(() => setLevel(l), DRINK_SIP_AT_MS + ((i + 1) * DRINK_MS) / (DRINK_STEPS - 1)));
    return () => ids.forEach((t) => window.clearTimeout(t));
  }, [drinking]);

  useLayoutEffect(() => {
    if (!drinking) return;
    const p = parts.current;
    const runs: Array<Animation | null> = [];
    if (prefersReducedMotion()) {
      runs.push(animate(p.flask, [{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: HEART_FADE_MS * 2, easing: 'ease-in-out' }));
    } else {
      const total = DRINK_SIP_AT_MS + DRINK_MS + 250;
      const back = 'rotate(-25deg)';
      runs.push(
        animate(
          p.flask,
          [
            { offset: 0, transform: 'rotate(0deg)', easing: 'cubic-bezier(0.3, 0.9, 0.4, 1)' },
            { offset: 300 / total, transform: back },
            { offset: (DRINK_SIP_AT_MS + DRINK_MS) / total, transform: back, easing: 'cubic-bezier(0.4, 0, 0.3, 1.3)' },
            { offset: 1, transform: 'rotate(0deg)' },
          ],
          { duration: total },
        ),
      );
      runs.push(
        animate(
          p.cork,
          [
            { opacity: 1, transform: 'translate(0, 0) rotate(0deg)' },
            { offset: 0.35, opacity: 1, transform: `translate(${2 * unit}px, ${-14 * unit}px) rotate(-18deg)` },
            { opacity: 0, transform: `translate(${5 * unit}px, ${-26 * unit}px) rotate(-40deg)` },
          ],
          { duration: 420, delay: 60, easing: 'ease-out', fill: 'forwards' },
        ),
      );
      runs.push(
        animate(
          p.bubbles,
          [
            { opacity: 1, transform: 'translateY(0)' },
            { offset: 0.8, opacity: 1 },
            { opacity: 0, transform: `translateY(${-14 * unit}px)` },
          ],
          { duration: DRINK_MS, delay: DRINK_SIP_AT_MS, easing: 'ease-in', fill: 'forwards' },
        ),
      );
    }
    return () => runs.forEach((r) => r?.cancel());
  }, [drinking, unit]);

  const layerOf = (part: PotionPart): React.JSX.Element => (
    <span
      key={part}
      className="heart-art-part"
      data-part={part}
      ref={(el) => void (parts.current[part] = el)}
      style={placeOf(drawing.layers[part].box, view, pivots[part])}
      dangerouslySetInnerHTML={{ __html: svgOf(drawing.layers[part]) }}
    />
  );
  const foot = pivots.back;
  return (
    <span className="heart-art potion-art" data-level={level} style={{ width: size, height: size }} aria-hidden="true">
      {layerOf('glow')}
      <span className="heart-art-group" ref={(el) => void (parts.current.flask = el)} style={{ transformOrigin: `${pct(foot[0], view)} ${pct(foot[1], view)}` }}>
        {FLASK_PARTS.map(layerOf)}
      </span>
    </span>
  );
}
