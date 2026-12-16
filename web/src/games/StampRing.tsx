import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ringCatches,
  ringFront,
  ringLoops,
  ringOffset,
  ringRadius,
  ringSettle,
  ringStep,
  ringTowards,
  ringWrap,
  stampShapeFor,
  stampSize,
  stampSvg,
  type HueName,
} from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { ChevronIcon } from '../components/icons';
import { haptic } from '../lib/haptics';
import { playsMotion } from '../lib/motion';
import './stamp-ring.css';

/** A stamp on the ring: its key, its name in the reader's language, and the hue of its paper. */
export interface RingItem {
  id: string;
  name: string;
  hue: HueName;
}

/** What the ring calls itself and its stamps, in the reader's language. */
export interface RingWords {
  /** the ring's name, as a group */
  label: string;
  /** one stamp, as a slide of the carousel */
  slide: string;
  /** the front stamp's button that turns it over */
  about: (name: string) => string;
  previous: string;
  next: string;
}

/** The room between neighbouring stamps on the drum, from edge to edge. */
const RING_GAP = 28;
/** The depth of the view, in stamp widths: close enough that the sides turn visibly away. */
const RING_DEPTH = 3.4;
/** How far a finger travels to turn the ring by one stamp, in stamp widths. */
const DRAG_STAMP = 0.9;
/** A press that moves less than this is a tap, not a drag. */
const DRAG_START = 6;
/** The spring that settles the ring on a stamp: stiff enough to feel quick, damped so it never swings back. */
const SPRING = { stiffness: 170, damping: 26 } as const;
/** How far past either end an arc gives under a finger before it holds. */
const ARC_GIVE = 0.3;
/**
 * The spring a stamp turns over on: it moves the moment it is pressed, passes edge on in about a seventh of a second
 * and lands without swinging back, which would show the other side again. A turn reversed part-way keeps its speed.
 */
const FLIP_SPRING = { stiffness: 120, damping: 22 } as const;

/**
 * The games' stamps on a turning drum (shared stamp-ring.ts). The front one faces the reader at full size, its neighbours
 * turn away round the drum and dim, and those on the far side show their backs through the gaps. A drag or a flick turns
 * it and it settles on one, with a light tick as each comes to the front; a horizontal wheel, the arrow keys, the side
 * arrows and the row of covers under it turn it too. Pressing a side one brings it round, and pressing the front one turns
 * it over to read about it on its back. The page draws each face, back and small cover.
 *
 * The ring is drawn by writing one transform per frame to the drum and a shade to each stamp, never through React state,
 * so a turn costs no renders until another stamp reaches the front. Each stamp's hinge is written the same way, with
 * which side is up, so only one side is ever drawn. It follows the carousel pattern for assistive
 * technology: one stamp is shown at a time, the others are hidden, and a change is announced. Under Reduce Motion every
 * turn is a jump.
 */
export function StampRing<T extends RingItem>({
  items,
  front,
  onFront,
  width,
  dir,
  ready,
  words,
  face,
  back,
  thumb,
  children,
}: {
  items: readonly T[];
  front: number;
  /** Called as another stamp reaches the front, by any means. */
  onFront: (index: number) => void;
  width: number;
  dir: 'ltr' | 'rtl';
  /** False while the list may still grow, so the stamps wait unseen rather than rearrange in view. */
  ready: boolean;
  words: RingWords;
  /** A stamp's face, at the ring's width; `front` says it is the one facing the reader. */
  face: (item: T, front: boolean) => React.ReactNode;
  /** The words on a stamp's back. */
  back: (item: T) => React.ReactNode;
  /** A stamp's small cover, in the row under the ring. */
  thumb: (item: T) => React.ReactNode;
  /** What goes between the ring and the row of covers: what is done with the front stamp. */
  children?: React.ReactNode;
}): React.JSX.Element {
  const t = useT();
  const count = items.length;
  const height = stampSize(width, true).height;
  const step = ringStep(count);
  const radius = ringRadius(width, RING_GAP, count);
  // A right-to-left reader's next stamp is on the left.
  const sign = dir === 'rtl' ? -1 : 1;
  const [flipped, setFlipped] = useState(false);
  const [announced, setAnnounced] = useState(false);

  const stage = useRef<HTMLDivElement>(null);
  const drum = useRef<HTMLDivElement>(null);
  const cards = useRef<Array<HTMLDivElement | null>>([]);
  const hinges = useRef<Array<HTMLDivElement | null>>([]);
  // Where the ring stands, as a fractional index; kept out of state so a turn costs no renders.
  const position = useRef(front);
  const shown = useRef(front);
  const frame = useRef(0);

  /** Draws the ring at `at`: the drum's turn, and each stamp's shade and whether it is drawn at all. */
  const paint = (at: number): void => {
    const el = drum.current;
    if (!el) return;
    el.style.transform = `translateZ(${-radius}px) rotateY(${-at * step * sign}deg)`;
    cards.current.forEach((card, i) => {
      if (!card) return;
      const angle = Math.abs(ringOffset(i, at, count) * step);
      card.style.setProperty('--shade', Math.min(1, angle / 90).toFixed(3));
      card.style.visibility = angle < 160 ? '' : 'hidden';
    });
  };

  /** Moves the ring to `at`, telling the page and the hand when another stamp reaches the front. */
  const moveTo = (at: number): void => {
    position.current = at;
    paint(at);
    const next = ringFront(at, count);
    if (next === shown.current) return;
    shown.current = next;
    setFlipped(false);
    setAnnounced(true);
    haptic('tap');
    onFront(next);
  };

  /** Ends a turn on stamp `target`. A closed ring is brought back into one turn, which looks the same and keeps the numbers small. */
  const land = (target: number): void => moveTo(ringLoops(count) ? ringWrap(target, count) : target);

  // Where a spring is taking the ring, so a second press while it turns goes on from there.
  const heading = useRef<number | null>(null);

  /** Springs the ring to `target`, starting at `velocity` stamps a second; a jump where motion is off. */
  const settle = (target: number, velocity = 0): void => {
    cancelAnimationFrame(frame.current);
    heading.current = target;
    if (!playsMotion()) {
      heading.current = null;
      moveTo(target);
      return;
    }
    let at = position.current;
    let speed = velocity;
    let last = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(0.032, Math.max(0, (now - last) / 1000));
      last = now;
      speed += (-SPRING.stiffness * (at - target) - SPRING.damping * speed) * dt;
      at += speed * dt;
      if (Math.abs(at - target) < 0.0005 && Math.abs(speed) < 0.005) {
        heading.current = null;
        land(target);
        return;
      }
      moveTo(at);
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  /** Stops the ring where it is: a finger caught it, or it is being laid out again. */
  const hold = (): void => {
    cancelAnimationFrame(frame.current);
    heading.current = null;
  };

  // ---- each stamp's hinge ----------------------------------------------------------------
  // How far over each stamp is, from 0 (face up) to 1 (its back up), and the turns under way with their speed.
  const over = useRef<number[]>([]);
  const swings = useRef(new Map<number, { to: number; speed: number }>());
  const flipFrame = useRef(0);
  const flipLast = useRef<number | null>(null);

  /** Draws stamp `i` turned `at` of the way over, with the side that is up; the stylesheet draws only that side. */
  const drawHinge = (i: number, at: number): void => {
    over.current[i] = at;
    const el = hinges.current[i];
    if (!el) return;
    el.style.transform = at !== 0 ? `rotateY(${at * 180 * sign}deg)` : '';
    el.dataset.side = at > 0.5 ? 'back' : 'face';
  };

  const stepHinges = (now: number): void => {
    flipFrame.current = 0;
    // The first frame of a turn moves it by a frame's worth, so a press is answered at once.
    const dt = Math.min(0.032, Math.max(0, (now - (flipLast.current ?? now - 16)) / 1000));
    flipLast.current = now;
    for (const [i, swing] of swings.current) {
      const from = over.current[i] ?? 0;
      swing.speed += (-FLIP_SPRING.stiffness * (from - swing.to) - FLIP_SPRING.damping * swing.speed) * dt;
      let at = from + swing.speed * dt;
      if (Math.abs(at - swing.to) < 0.001 && Math.abs(swing.speed) < 0.01) {
        at = swing.to;
        swings.current.delete(i);
      }
      drawHinge(i, at);
    }
    if (swings.current.size > 0) flipFrame.current = requestAnimationFrame(stepHinges);
    else flipLast.current = null;
  };

  /** Turns every stamp to the side it should show: the front one over while it is flipped, the rest face up. */
  const turnHinges = (jump: boolean): void => {
    for (let i = 0; i < count; i++) {
      const to = i === front && flipped ? 1 : 0;
      const swing = swings.current.get(i);
      if (jump || !playsMotion()) {
        swings.current.delete(i);
        drawHinge(i, to);
      } else if (swing) swing.to = to;
      else if ((over.current[i] ?? 0) !== to) swings.current.set(i, { to, speed: 0 });
    }
    if (swings.current.size > 0 && !flipFrame.current) flipFrame.current = requestAnimationFrame(stepHinges);
  };
  const swing = useEffectEvent((): void => turnHinges(false));
  useEffect(() => swing(), [flipped, front]);

  // The ring is laid out again whenever its stamps, size or direction change, standing still on the front stamp.
  const layOut = useEffectEvent((): void => {
    hold();
    position.current = front;
    shown.current = front;
    paint(front);
    cancelAnimationFrame(flipFrame.current);
    flipFrame.current = 0;
    flipLast.current = null;
    swings.current.clear();
    over.current.length = count;
    turnHinges(true);
  });
  useLayoutEffect(() => layOut(), [count, width, radius, step, sign]);

  // A front the page chose itself turns the ring to it; one the ring reported is where it already is.
  const follow = useEffectEvent((): void => {
    if (front !== shown.current) settle(ringTowards(position.current, front, count));
  });
  useEffect(() => follow(), [front]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      cancelAnimationFrame(flipFrame.current);
    },
    [],
  );

  /** Turns the ring by `by` stamps from where it stands or is heading. */
  const turn = (by: number): void => {
    const from = heading.current ?? Math.round(position.current);
    const to = ringLoops(count) ? from + by : Math.max(0, Math.min(count - 1, from + by));
    setFlipped(false);
    settle(to);
  };

  /** Turns the ring the short way round to stamp `index`. */
  const bring = (index: number): void => {
    setFlipped(false);
    settle(ringTowards(heading.current ?? position.current, index, count));
  };

  // ---- dragging, flicking and the wheel --------------------------------------------------
  // `caught` says the press stopped a turning ring, which it then only settles, as a scrolling list is caught.
  const drag = useRef<{ id: number; x: number; from: number; moved: boolean; caught: boolean; trail: Array<{ at: number; time: number }> } | null>(null);
  const swallowClick = useRef(false);
  const stampPx = width * DRAG_STAMP;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    // A drag that ended off the ring never got its click, so a new press starts with nothing to swallow.
    swallowClick.current = false;
    if (e.button !== 0 || count < 2) return;
    // A ring still seen turning is caught; one already still to the eye ends its turn, and the press is on its stamp.
    const turning = heading.current;
    const caught = ringCatches(position.current, turning);
    hold();
    if (turning !== null && !caught) land(turning);
    drag.current = { id: e.pointerId, x: e.clientX, from: position.current, moved: false, caught, trail: [{ at: position.current, time: e.timeStamp }] };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(dx) < DRAG_START) return;
      d.moved = true;
      setFlipped(false);
      stage.current?.setPointerCapture?.(e.pointerId);
    }
    let at = d.from - (dx / stampPx) * sign;
    if (!ringLoops(count)) {
      // An arc gives a little past its ends and no further, so it is felt to stop.
      const held = Math.max(0, Math.min(count - 1, at));
      at = held + (at - held) * ARC_GIVE;
    }
    moveTo(at);
    d.trail.push({ at, time: e.timeStamp });
    while (d.trail.length > 2 && e.timeStamp - d.trail[0]!.time > 100) d.trail.shift();
  };
  const release = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) {
      // A tap or a page scroll that stopped the ring mid-turn leaves it on the nearest stamp, never between two; the tap
      // that caught it is not also a press on the stamp under it.
      if (d.caught || position.current !== Math.round(position.current)) {
        swallowClick.current = d.caught && !cancelled;
        settle(ringSettle(position.current, 0, count));
      }
      return;
    }
    swallowClick.current = !cancelled;
    const first = d.trail[0]!;
    const last = d.trail[d.trail.length - 1]!;
    const span = (last.time - first.time) / 1000;
    const velocity = cancelled || span <= 0 ? 0 : (last.at - first.at) / span;
    settle(ringSettle(position.current, velocity, count), velocity);
  };

  // A press that ended a drag is not a tap on the stamp under it; a tap on a side stamp brings it round.
  const onClickCapture = (e: React.MouseEvent): void => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const onClick = (e: React.MouseEvent): void => {
    const card = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-ring]') : null;
    const index = card ? Number(card.dataset.ring) : -1;
    if (index >= 0 && index !== front) bring(index);
  };

  // A sideways wheel or trackpad swipe turns the ring and settles when it stops; an upright one scrolls the page.
  const wheelRest = useRef(0);
  const onWheel = useEffectEvent((e: WheelEvent): void => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || count < 2) return;
    e.preventDefault();
    hold();
    setFlipped(false);
    const at = position.current + (e.deltaX / stampPx) * sign;
    moveTo(ringLoops(count) ? at : Math.max(0, Math.min(count - 1, at)));
    window.clearTimeout(wheelRest.current);
    wheelRest.current = window.setTimeout(() => settle(ringSettle(position.current, 0, count)), 140);
  });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const listen = (e: WheelEvent): void => onWheel(e);
    el.addEventListener('wheel', listen, { passive: false });
    return () => {
      el.removeEventListener('wheel', listen);
      window.clearTimeout(wheelRest.current);
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent): void => {
    const ahead = e.key === 'ArrowRight' ? sign : e.key === 'ArrowLeft' ? -sign : 0;
    if (ahead !== 0) {
      e.preventDefault();
      turn(ahead);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      bring(e.key === 'Home' ? 0 : count - 1);
    } else if (e.key === 'Escape' && flipped) {
      setFlipped(false);
    }
  };

  // The back of a stamp: the same perforated paper, painted by the stylesheet in the page's dark slate.
  const backPaper = useMemo(
    () => ({ __html: stampSvg({ width, height, paper: 'currentColor', glow: 'none', strength: 0, ...stampShapeFor(width) }) }),
    [width, height],
  );

  const place = (i: number): string => t('pictures.position', { n: i + 1, total: count });
  const current = items[front];
  const stageStyle = {
    '--gp-ring-width': `${width}px`,
    '--gp-ring-height': `${height}px`,
    '--gp-ring-depth': `${Math.round(width * RING_DEPTH)}px`,
  } as React.CSSProperties;

  return (
    <div className="gp-ring" role="group" aria-roledescription={t('games.ring.carousel')} aria-label={words.label} onKeyDown={onKeyDown}>
      <div className="gp-ring-view">
        <div
          ref={stage}
          className={`gp-ring-stage${ready ? ' is-ready' : ''}`}
          style={stageStyle}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => release(e, false)}
          onPointerCancel={(e) => release(e, true)}
          onClickCapture={onClickCapture}
          onClick={onClick}
        >
          <div ref={drum} className="gp-ring-drum">
            {items.map((g, i) => {
              const isFront = i === front;
              const far = Math.abs(ringOffset(i, front, count)) > 2;
              return (
                <div
                  key={g.id}
                  ref={(el) => {
                    cards.current[i] = el;
                  }}
                  data-ring={i}
                  className={`gp-ring-card hue-${g.hue}${isFront ? ' is-front' : ''}${isFront && flipped ? ' is-flipped' : ''}${far ? ' is-far' : ''}`}
                  style={{ transform: `rotateY(${i * step * sign}deg) translateZ(${radius}px)` }}
                  role="group"
                  aria-roledescription={words.slide}
                  aria-label={`${place(i)}: ${g.name}`}
                  aria-hidden={isFront ? undefined : true}
                >
                  <div
                    ref={(el) => {
                      hinges.current[i] = el;
                    }}
                    className="gp-ring-flip"
                  >
                    <article className="gp-ring-face gp-ring-face--front">
                      {face(g, isFront)}
                    </article>
                    <div id={`gp-ring-back-${g.id}`} className="gp-ring-face gp-ring-face--back">
                      <span className="gp-ring-back-paper" aria-hidden="true" dangerouslySetInnerHTML={backPaper} />
                      <div className="gp-ring-back-words">{back(g)}</div>
                    </div>
                  </div>
                  {isFront && (
                    <button
                      type="button"
                      className="gp-ring-press"
                      aria-expanded={flipped}
                      aria-controls={`gp-ring-back-${g.id}`}
                      aria-label={words.about(g.name)}
                      onClick={() => setFlipped((was) => !was)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
        {count > 1 && (
          <>
            <button type="button" className="gp-ring-arrow gp-ring-arrow--back" aria-label={words.previous} onClick={() => turn(-1)}>
              <ChevronIcon size={20} />
            </button>
            <button type="button" className="gp-ring-arrow gp-ring-arrow--ahead" aria-label={words.next} onClick={() => turn(1)}>
              <ChevronIcon size={20} />
            </button>
          </>
        )}
      </div>

      {children}

      {/* Every stamp's cover in a row: where the ring stands, and a way straight to any of them. */}
      {count > 1 && (
        <div className="gp-ring-index">
          {items.map((g, i) => (
            <button
              key={g.id}
              type="button"
              className={`gp-ring-dot hue-${g.hue}${i === front ? ' is-front' : ''}`}
              aria-label={`${place(i)}: ${g.name}`}
              aria-current={i === front ? 'true' : undefined}
              onClick={() => bring(i)}
            >
              {thumb(g)}
            </button>
          ))}
        </div>
      )}

      {/* Said when another stamp comes round, not when the page opens. */}
      <p className="sr-only" aria-live="polite">
        {announced && current ? `${place(front)}: ${current.name}` : ''}
      </p>
    </div>
  );
}
