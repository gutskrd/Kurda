import { useEffect, useId, useMemo, useRef } from 'react';
import {
  BLINK_STEPS,
  BREATH,
  BROW_STATES,
  CHARACTER_HABITS,
  HABITS,
  MOUTH_SHAPES,
  SWAY,
  actFor,
  between,
  characterArt,
  cropBody,
  cropBox,
  eyeShift,
  eyesAt,
  eyesFor,
  glanceTarget,
  partInDepth,
  pickAct,
  reactionAct,
  rigLayer,
  rigNeck,
  sampleKeys,
  skullClip,
  type ActName,
  type BrowState,
  type CharacterArt,
  type CharacterBox,
  type CharacterCrop,
  type CharacterId,
  type CharacterPoint,
  type CharacterReaction,
  type CheekState,
  type EyeState,
  type Keys,
  type MouthShape,
} from '@kurda/shared';
import { prefersReducedMotion } from '../lib/motion';
import './characters.css';

export type { CharacterReaction } from '@kurda/shared';

/** How often the timer updates the eyes, often enough never to miss a blink's closed frame. */
const BLINK_TICK_MS = 60;

/**
 * Each character's drawing is made once under this prefix and copied with the prefix swapped per instance, since
 * `characterArt` caches a drawing for every prefix it is asked for.
 */
const TEMPLATE = 'sctpl';

const box = (b: CharacterBox): string => `${b.x} ${b.y} ${b.w} ${b.h}`;
const px = (p: CharacterPoint): string => `${p.x}px ${p.y}px`;
/** A group that turns or grows about `p`, in the drawing's own units. */
const about = (p: CharacterPoint): string => ` style="transform-origin:${px(p)}"`;

/**
 * Where a figure stands and its height for hopping: its feet, or for the head-and-neck crop at a window, the foot of
 * the box shown.
 */
function ground(art: CharacterArt, frame: CharacterBox, crop: CharacterCrop): { y: number; height: number } {
  const stand = crop === 'head' ? frame : art.viewBox;
  return { y: stand.y + stand.h, height: stand.h };
}

/**
 * One inline SVG with every layer: the body, then the head with every eye state, brow, blush and all twelve mouths,
 * all hidden but the shown one, so expressions only flip attributes. The deer's ears, pupils and nose, Xezo's loose
 * hair and the near end of Hamo's moustache are separate groups so they can move.
 */
function drawing(art: CharacterArt, prefix: string, frame: CharacterBox, crop: CharacterCrop, mirrored: boolean, turnable: boolean): string {
  const own = (part: string): string => part.split(`${TEMPLATE}-`).join(`${prefix}-`);
  const hidden = ' visibility="hidden"';
  const feet = { x: frame.x + frame.w / 2, y: ground(art, frame, crop).y };
  const rig = art.rig;
  const states: EyeState[] = ['half', 'closed', 'happy', 'wink', 'wide'];
  // The deer's eyes are always whites and pupils, with a lid over them for a blink or a smile.
  const eyes = rig
    ? own(rig.look.whites) +
      `<g data-pupil="left">${own(rig.look.left.art)}</g><g data-pupil="right">${own(rig.look.right.art)}</g>` +
      '<g data-eyes="open"></g>' +
      states.map((s) => `<g data-eyes="${s}"${hidden}>${own(s === 'half' ? rig.look.half : eyesFor(art, s))}</g>`).join('')
    : `<g data-eyes="open">${own(art.eyes.open)}</g>` + states.map((s) => `<g data-eyes="${s}"${hidden}>${own(eyesFor(art, s))}</g>`).join('');
  // The brows (the deer's lids) over the eyes, and the cheeks if they blush.
  const face =
    BROW_STATES.map((b) => `<g data-brows="${b}"${b === 'neutral' ? '' : hidden}>${own(art.brows?.states[b] ?? '')}</g>`).join('') +
    (art.cheeks ? `<g data-cheeks="blush"${hidden}>${own(art.cheeks.blush)}</g>` : '');
  const hair = art.hair ? `<g data-sc="hair"${about(art.hair.pivot)}>${own(art.hair.art)}</g>` : '';
  const ear = (side: 'left' | 'right', inner = own(rig!.ears[side].art)): string => `<g data-sc="ear-${side}"${about(rig!.ears[side].pivot)}>${inner}</g>`;
  // Drawn to turn, the antlers and ears are groups the page turns (shared head-turn.ts), and every shape of the face is
  // a piece the page places as the whole head turns (head-round.ts).
  const round = turnable && rig?.antlers && rig.faceLayers ? rig.antlers : null;
  const turned = (name: string, inner: string): string => `<g data-turn="${name}">${inner}</g>`;
  // Turning, every shape of his face rides on its piece of his head (`data-piece`), placed by the page as he turns,
  // what lies on his face kept within his outline; the ears and antlers show their depth (`data-sink`), and the neck
  // rides round under the head (`data-neck`).
  const clipId = `${prefix}-turnface`;
  const deep = (name: string, part: 'ear' | 'antler', markup: string): string => partInDepth(own(markup), part, `${clipId}-${name}`);
  const head = round
    ? turned('antler-left', deep('antler-left', 'antler', round.left.art)) +
      turned('antler-right', deep('antler-right', 'antler', round.right.art)) +
      turned('ear-left', ear('left', deep('ear-left', 'ear', rig!.ears.left.art))) +
      turned('ear-right', ear('right', deep('ear-right', 'ear', rig!.ears.right.art))) +
      skullClip(clipId) +
      rigLayer(own(rig!.faceLayers!.outline), 'outline', clipId)
    : rig
      ? own(rig.crown) + ear('left') + ear('right') + own(rig.face)
      : own(art.brows?.bare ?? art.head) + hair;
  const nose = rig
    ? `<g data-sc="nose"${about(rig.sniff)}>${own(art.overlay)}</g>`
    : art.moustache
      ? own(art.moustache.body) + `<g data-sc="lift"${about(art.moustache.end.pivot)}>${own(art.moustache.end.art)}</g>`
      : own(art.overlay);
  const mouths = MOUTH_SHAPES.map((v) => `<g data-mouth="${v}"${v === 'rest' ? '' : hidden}>${own(art.mouths[v])}</g>`).join('');
  // A soft shadow on the ground under a standing figure.
  const shadow =
    crop === 'full'
      ? `<defs><radialGradient id="${prefix}-ground"><stop offset="0" stop-color="#2a1408" stop-opacity="0.3"/><stop offset="1" stop-color="#2a1408" stop-opacity="0"/></radialGradient></defs>` +
        `<ellipse data-sc="shadow" cx="${feet.x}" cy="${feet.y - frame.h * 0.012}" rx="${frame.w * 0.4}" ry="${frame.h * 0.022}" fill="url(#${prefix}-ground)"${about(feet)}/>`
      : '';
  return (
    // Standing on the bottom of its box, so a bust's shoulders meet the edge.
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box(frame)}" width="100%" height="100%" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">` +
    // Mirrored about the middle of its box, so a slightly turned face turns the other way.
    (mirrored ? `<g transform="matrix(-1 0 0 1 ${2 * frame.x + frame.w} 0)">` : '<g>') +
    shadow +
    `<g class="sc-breathe"${about(feet)}><g data-sc="wiggle"${about(feet)}><g data-sc="hop"${about(feet)}>` +
    (round && crop === 'head' ? rigNeck(own(cropBody(art, crop))) : own(cropBody(art, crop))) +
    `<g class="sc-drift"${about(art.headPivot)}><g data-sc="tilt"${about(art.headPivot)}>` +
    head +
    (round
      ? rigLayer(own(rig!.faceLayers!.features), 'fur', clipId) + rigLayer(eyes + face, 'eyes', clipId) + rigLayer(mouths + nose, 'fur', clipId)
      : eyes + face + mouths + nose) +
    '</g></g></g></g></g></g>' +
    '</svg>'
  );
}

/** A track's keys as the frames of a web animation, each value written by `write`. */
function frames(keys: Keys, write: (v: number) => string): Keyframe[] {
  return keys.map(([t, v]) => ({ offset: t, transform: write(v), easing: 'ease-in-out' }));
}

/** The hop: rise and stretch on one group, sampled at every key of either. */
function hopFrames(rise: Keys | undefined, stretch: Keys | undefined, height: number): Keyframe[] {
  const times = [...new Set([...(rise ?? []).map(([t]) => t), ...(stretch ?? []).map(([t]) => t)])].sort((a, b) => a - b);
  return times.map((t) => {
    const up = rise ? sampleKeys(rise, t) : 0;
    const tall = stretch ? sampleKeys(stretch, t) : 1;
    // A crouch widens a little and a stretch narrows, as something soft does.
    const wide = 1 + (1 - tall) * 0.6;
    return { offset: t, transform: `translateY(${-up * height}px) scale(${wide}, ${tall})`, easing: 'ease-in-out' };
  });
}

export interface CharacterProps {
  who: CharacterId;
  /** The whole figure, head to waist, head and shoulders, or head and neck. */
  crop?: CharacterCrop;
  /** The height in pixels; when omitted the stylesheet sizes it and the drawing keeps its shape. */
  size?: number;
  /**
   * Reacts on mount with one and each time it changes: `cheer` and `hmm` for answers, the rest of shared
   * `CharacterReaction` for other moments, each played the character's own way.
   */
  reaction?: CharacterReaction | null;
  /** An act to play now (shared `ACTS`, by name), and again each time `at` changes: a scene where the same act comes round again. */
  cue?: { act: ActName; at: number } | null;
  /** Mirrored, so a slightly turned face turns the other way. */
  mirrored?: boolean;
  /**
   * Holds still, as under Reduce Motion. For a drawing inside a turned 3D phone, where browsers render moving content
   * at a lower resolution.
   */
  still?: boolean;
  /**
   * Draws the head ready to turn aside, for a character drawn for it (the deer): the antlers and ears as `data-turn`
   * groups and every shape of the face as a `data-piece` group, whose transforms the page sets as the head turns
   * (usePeekMotion). Untouched, they face us.
   */
  turnable?: boolean;
}

/**
 * A character (Hevalo, Hamo or Xezo) beside the words, which say everything, so the picture is hidden from assistive
 * technology. The drawing is one inline SVG built once, and an expression flips attributes on a few of its groups,
 * never re-rendering React. While on screen it breathes and drifts (a stylesheet animation), blinks on a timer, glances
 * about and has its own habits (shared `CHARACTER_HABITS`). Its eyes never follow the pointer or a finger. `reaction`
 * and `cue` play acts (shared `actFor`) as web animations. Under Reduce Motion none of that moves, but reactions still
 * change the face.
 */
export function Character({ who, crop = 'bust', size, reaction = null, cue = null, mirrored = false, still = false, turnable = false }: CharacterProps): React.JSX.Element {
  const id = useId();
  const prefix = `sc${id.replace(/[^A-Za-z0-9]/g, '')}`;
  const art = useMemo(() => characterArt(who, TEMPLATE), [who]);
  const frame = cropBox(art, crop);
  const markup = useMemo(() => ({ __html: drawing(art, prefix, frame, crop, mirrored, turnable) }), [art, prefix, frame, crop, mirrored, turnable]);
  const root = useRef<HTMLSpanElement>(null);
  // Blinks count from when the character appeared.
  const born = useRef<number | null>(null);
  /** Plays an act; set by the effect below and a no-op until it has run. */
  const play = useRef<(name: ActName) => void>(() => undefined);

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    born.current ??= performance.now();
    const bornAt = born.current;
    const q = <T extends Element>(selector: string): T | null => host.querySelector<T>(selector);
    const mouths = new Map<string, Element>();
    host.querySelectorAll('[data-mouth]').forEach((g) => mouths.set(g.getAttribute('data-mouth') ?? '', g));
    const eyeGroups = new Map<string, Element>();
    host.querySelectorAll('[data-eyes]').forEach((g) => eyeGroups.set(g.getAttribute('data-eyes') ?? '', g));
    const browGroups = new Map<string, Element>();
    host.querySelectorAll('[data-brows]').forEach((g) => browGroups.set(g.getAttribute('data-brows') ?? '', g));
    const cheeks = q('[data-cheeks="blush"]');
    // The deer's pupils or a person's irises, which move when it looks at something.
    const pupils = art.rig
      ? { left: q<SVGGElement>('[data-pupil="left"]'), right: q<SVGGElement>('[data-pupil="right"]') }
      : { left: q<SVGGElement>('[data-iris="left"]'), right: q<SVGGElement>('[data-iris="right"]') };
    const reduced = { now: still || prefersReducedMotion() };
    const query = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

    // ---- What an act holds, over the blinks ----
    const held: { eyes: EyeState | null; mouth: MouthShape | null; brows: BrowState | null; cheeks: CheekState | null } = {
      eyes: null,
      mouth: null,
      brows: null,
      cheeks: null,
    };

    // ---- Drawing ----
    const show = (el: Element | null | undefined, on: boolean): void => {
      if (on) el?.removeAttribute('visibility');
      else el?.setAttribute('visibility', 'hidden');
    };
    let shown: { mouth: MouthShape; eyes: EyeState; brows: BrowState; blush: boolean } | null = null;
    const draw = (): void => {
      const mouth = held.mouth ?? 'rest';
      const eyes = held.eyes ?? eyesAt(performance.now() - bornAt);
      const brows = held.brows ?? 'neutral';
      const blush = held.cheeks === 'blush';
      if (mouth !== shown?.mouth) mouths.forEach((g, shape) => show(g, shape === mouth));
      if (eyes !== shown?.eyes) eyeGroups.forEach((g, state) => show(g, state === eyes));
      if (brows !== shown?.brows) browGroups.forEach((g, state) => show(g, state === brows));
      if (blush !== shown?.blush) show(cheeks, blush);
      shown = { mouth, eyes, brows, blush };
    };
    draw();

    // ---- Blinking ----
    let blinker = 0;
    let onScreen = true;
    const awake = (): boolean => onScreen && !document.hidden;
    const stopBlinking = (): void => {
      window.clearInterval(blinker);
      blinker = 0;
    };

    // ---- Looking ----
    const look = (at: CharacterPoint | null): void => {
      if (!pupils.left || !pupils.right) return;
      if (!at) {
        pupils.left.style.transform = '';
        pupils.right.style.transform = '';
        return;
      }
      const shift = eyeShift(art, at);
      pupils.left.style.transform = `translate(${shift.left.x}px, ${shift.left.y}px)`;
      pupils.right.style.transform = `translate(${shift.right.x}px, ${shift.right.y}px)`;
    };

    // ---- Moving: acts as web animations, the rest as a stylesheet animation ----
    const can = (g: Element | null): g is Element & { animate: Element['animate'] } => !!g && typeof (g as Element).animate === 'function';
    const groups = {
      hop: q('[data-sc="hop"]'),
      wiggle: q('[data-sc="wiggle"]'),
      tilt: q('[data-sc="tilt"]'),
      earLeft: q('[data-sc="ear-left"]'),
      earRight: q('[data-sc="ear-right"]'),
      nose: q('[data-sc="nose"]'),
      lift: q('[data-sc="lift"]'),
      hair: q('[data-sc="hair"]'),
      shadow: q('[data-sc="shadow"]'),
    };
    const running: Animation[] = [];
    const holds: number[] = [];
    // When the current act ends, so a habit waits for it even when it moves nothing under Reduce Motion.
    let actUntil = 0;
    const stopAct = (): void => {
      running.splice(0).forEach((a) => a.cancel());
      holds.splice(0).forEach((h) => window.clearTimeout(h));
      actUntil = 0;
      held.eyes = null;
      held.mouth = null;
      held.brows = null;
      held.cheeks = null;
    };
    const run = (g: Element | null, keyframes: Keyframe[], ms: number): void => {
      if (!can(g) || keyframes.length < 2) return;
      running.push(g.animate(keyframes, { duration: ms, fill: 'none' }));
    };
    const act = (name: ActName): void => {
      const a = actFor(who, name);
      stopAct();
      actUntil = performance.now() + a.ms;
      if (!reduced.now) {
        if (art.rig) {
          if (a.earLeft) run(groups.earLeft, frames(a.earLeft, (v) => `rotate(${v}deg)`), a.ms);
          if (a.earRight) run(groups.earRight, frames(a.earRight, (v) => `rotate(${-v}deg)`), a.ms);
          if (a.sniff) run(groups.nose, frames(a.sniff, (v) => `scale(${v})`), a.ms);
        }
        if (a.rise || a.stretch) run(groups.hop, hopFrames(a.rise, a.stretch, ground(art, frame, crop).height), a.ms);
        if (a.rise && groups.shadow) run(groups.shadow, frames(a.rise, (v) => `scale(${1 - v * 4}, 1)`), a.ms);
        if (a.tilt) run(groups.tilt, frames(a.tilt, (v) => `rotate(${v}deg)`), a.ms);
        if (a.wiggle) run(groups.wiggle, frames(a.wiggle, (v) => `rotate(${v}deg)`), a.ms);
        if (a.lift) run(groups.lift, frames(a.lift, (v) => `rotate(${v}deg)`), a.ms);
        if (a.hair) run(groups.hair, frames(a.hair, (v) => `rotate(${v}deg)`), a.ms);
        // Pupils or irises alike.
        if (a.look) {
          look(a.look);
          holds.push(window.setTimeout(() => look(null), a.ms * 0.8));
        }
      }
      const hold = <T,>(spans: readonly (readonly [number, number, T])[] | undefined, set: (v: T | null) => void): void => {
        for (const [from, to, value] of spans ?? []) {
          holds.push(window.setTimeout(() => (set(value), draw()), from * a.ms));
          holds.push(window.setTimeout(() => (set(null), draw()), to * a.ms));
        }
      };
      hold(a.eyes, (v) => (held.eyes = v));
      hold(a.mouth, (v) => (held.mouth = v));
      hold(a.brows, (v) => (held.brows = v));
      hold(a.cheeks, (v) => (held.cheeks = v));
    };
    play.current = act;

    // ---- Habits ----
    let habits: number[] = [];
    const stopHabits = (): void => {
      habits.forEach((h) => window.clearTimeout(h));
      habits = [];
    };
    const every = (range: readonly [number, number], fn: () => void): void => {
      const next = (): void => {
        habits.push(
          window.setTimeout(() => {
            fn();
            next();
          }, between(range)),
        );
      };
      next();
    };
    const busy = (): boolean => performance.now() < actUntil || running.some((a) => a.playState === 'running');
    const startHabits = (): void => {
      stopHabits();
      if (!awake() || reduced.now) return;
      // The deer glances about.
      if (art.rig) {
        every(HABITS.glance, () => {
          if (busy()) return;
          look(glanceTarget());
          habits.push(window.setTimeout(() => look(null), between(HABITS.glanceHold)));
        });
      }
      // Each character's own habits.
      for (const habit of CHARACTER_HABITS[who]) every(habit.every, () => (busy() ? undefined : act(pickAct(habit))));
    };

    // The breath and drift run only while on screen and without Reduce Motion.
    const alive = (): void => {
      host.classList.toggle('is-alive', awake() && !reduced.now);
    };

    const resume = (): void => {
      alive();
      if (!awake()) {
        stopBlinking();
        stopHabits();
        return;
      }
      if (!blinker) blinker = window.setInterval(draw, BLINK_TICK_MS);
      if (habits.length === 0) startHabits();
    };

    const onMotion = (): void => {
      reduced.now = still || query?.matches === true;
      alive();
      startHabits();
    };
    query?.addEventListener?.('change', onMotion);

    // ---- On screen or not ----
    const watcher =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            const entry = entries[entries.length - 1];
            if (!entry) return;
            onScreen = entry.isIntersecting;
            resume();
          })
        : null;
    watcher?.observe(host);
    document.addEventListener('visibilitychange', resume);
    resume();

    return () => {
      stopBlinking();
      stopHabits();
      stopAct();
      watcher?.disconnect();
      document.removeEventListener('visibilitychange', resume);
      query?.removeEventListener?.('change', onMotion);
      play.current = () => undefined;
    };
  }, [markup, art, frame, crop, still, who]);

  // A reaction plays when given and each time it changes; the deer pricks up his ears on arriving.
  const arrived = useRef(false);
  useEffect(() => {
    const wait = window.setTimeout(() => {
      if (reaction) play.current(reactionAct(who, reaction));
      else if (!arrived.current && art.rig) play.current('arrive');
      arrived.current = true;
    }, reaction ? 120 : 160);
    return () => window.clearTimeout(wait);
  }, [reaction, art, who]);

  // A cue plays as given, once for each beat it is given on.
  const cueAct = cue?.act ?? null;
  const cueAt = cue?.at ?? null;
  useEffect(() => {
    if (cueAct) play.current(cueAct);
  }, [cueAct, cueAt]);

  const style = {
    aspectRatio: `${frame.w} / ${frame.h}`,
    // The same shape as a number, so a place can set the width outright where a browser would not derive it.
    '--sc-ratio': (frame.w / frame.h).toFixed(4),
    // The breath and drift timings from the shared numbers, for the stylesheet's animations.
    '--sc-breath-ms': `${BREATH.ms}ms`,
    '--sc-breath': `${1 + BREATH.depth}`,
    '--sc-sway-ms': `${SWAY.ms}ms`,
    '--sc-sway': `${SWAY.degrees}deg`,
    '--sc-blink-ms': `${BLINK_STEPS.shut}ms`,
  } as React.CSSProperties;
  if (size) {
    style.height = size;
    style.width = (size * frame.w) / frame.h;
  }
  return <span ref={root} className="character" data-who={who} data-crop={crop} style={style} aria-hidden="true" dangerouslySetInnerHTML={markup} />;
}
