import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  gameEmblemHue,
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
  type GameEmblem,
} from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { ChevronIcon } from '../components/icons';
import { haptic } from '../lib/haptics';
import { playsMotion } from '../lib/motion';
import { GameArt } from './GameArt';
import { GameStamp } from './GameStamp';
import './stamp-ring.css';

/** A game as the ring shows it, its words already in the reader's language. */
export interface RingGame {
  id: GameEmblem;
  name: string;
  meaning: string | null;
  /** What the game is, printed on the back of its stamp. */
  body: string;
  /** Who it is played with. */
  company: string;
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
 * The Games page's stamps on a turning drum (shared stamp-ring.ts): the front stamp faces the reader at full size, its
 * neighbours turn away round the drum and dim, and stamps on the far side show their backs through the gaps. A drag or a
 * flick turns it and it settles on a stamp, with a light tick as each one comes to the front; a horizontal wheel, the
 * arrow keys, the side arrows and the row of covers under it turn it too. Pressing a side stamp brings it round, and
 * pressing the front one turns it over to read what the game is on its back.
 *
 * The ring is drawn by writing one transform per frame to the drum and a shade to each stamp, never through React state,
 * so a turn costs no renders until another stamp reaches the front. It follows the carousel pattern for assistive
 * technology: one stamp is shown at a time, the others are hidden, and a change is announced. Under Reduce Motion every
 * turn is a jump.
 */
export function StampRing({
  games,
  front,
  onFront,
  width,
  dir,
  ready,
  coverRef,
  children,
}: {
  games: readonly RingGame[];
  front: number;
  /** Called as another stamp reaches the front, by any means. */
  onFront: (index: number) => void;
  width: number;
  dir: 'ltr' | 'rtl';
  /** False while the list may still grow, so the stamps wait unseen rather than rearrange in view. */
  ready: boolean;
  /** The front stamp's cover, for the game page it grows into. */
  coverRef?: React.Ref<HTMLSpanElement>;
  /** What goes between the ring and the row of covers: the front game's ways in. */
  children?: React.ReactNode;
}): React.JSX.Element {
  const t = useT();
  const count = games.length;
  const { height } = stampSize(width, true);
  const step = ringStep(count);
  const radius = ringRadius(width, RING_GAP, count);
  // A right-to-left reader's next game is on the left.
  const sign = dir === 'rtl' ? -1 : 1;
  const [flipped, setFlipped] = useState(false);
  const [announced, setAnnounced] = useState(false);

  const stage = useRef<HTMLDivElement>(null);
  const drum = useRef<HTMLDivElement>(null);
  const cards = useRef<Array<HTMLDivElement | null>>([]);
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
        // A closed ring is brought back into one turn, which looks the same and keeps the numbers small.
        moveTo(ringLoops(count) ? ringWrap(target, count) : target);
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

  // The ring is laid out again whenever its stamps, size or direction change, standing still on the front stamp.
  const layOut = useEffectEvent((): void => {
    hold();
    position.current = front;
    shown.current = front;
    paint(front);
  });
  useLayoutEffect(() => layOut(), [count, width, radius, step, sign]);

  // A front the page chose itself turns the ring to it; one the ring reported is where it already is.
  const follow = useEffectEvent((): void => {
    if (front !== shown.current) settle(ringTowards(position.current, front, count));
  });
  useEffect(() => follow(), [front]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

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
    const caught = heading.current !== null;
    hold();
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
  const current = games[front];
  const stageStyle = {
    '--gp-ring-width': `${width}px`,
    '--gp-ring-height': `${height}px`,
    '--gp-ring-depth': `${Math.round(width * RING_DEPTH)}px`,
  } as React.CSSProperties;

  return (
    <div className="gp-ring" role="group" aria-roledescription={t('games.ring.carousel')} aria-label={t('games.title')} onKeyDown={onKeyDown}>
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
            {games.map((g, i) => {
              const isFront = i === front;
              const far = Math.abs(ringOffset(i, front, count)) > 2;
              return (
                <div
                  key={g.id}
                  ref={(el) => {
                    cards.current[i] = el;
                  }}
                  data-ring={i}
                  className={`gp-ring-card hue-${gameEmblemHue(g.id)}${isFront ? ' is-front' : ''}${isFront && flipped ? ' is-flipped' : ''}${far ? ' is-far' : ''}`}
                  style={{ transform: `rotateY(${i * step * sign}deg) translateZ(${radius}px)` }}
                  role="group"
                  aria-roledescription={t('games.ring.slide')}
                  aria-label={`${place(i)}: ${g.name}`}
                  aria-hidden={isFront ? undefined : true}
                >
                  <div className="gp-ring-flip">
                    <article className="gp-ring-face gp-ring-face--front">
                      {/* Only the stamp in front moves; the rest rest. */}
                      <GameStamp game={g.id} name={g.name} meaning={g.meaning} width={width} large moving={isFront} coverRef={isFront ? coverRef : undefined} />
                    </article>
                    <div id={`gp-ring-back-${g.id}`} className="gp-ring-face gp-ring-face--back">
                      <span className="gp-ring-back-paper" aria-hidden="true" dangerouslySetInnerHTML={backPaper} />
                      <div className="gp-ring-back-words">
                        <p className="gp-ring-back-name" dir="auto" aria-hidden="true">
                          {g.name}
                        </p>
                        <p className="gp-ring-back-body">{g.body}</p>
                        <p className="gp-ring-back-company">{g.company}</p>
                      </div>
                    </div>
                  </div>
                  {isFront && (
                    <button
                      type="button"
                      className="gp-ring-press"
                      aria-expanded={flipped}
                      aria-controls={`gp-ring-back-${g.id}`}
                      aria-label={t('games.ring.about', { name: g.name })}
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
            <button type="button" className="gp-ring-arrow gp-ring-arrow--back" aria-label={t('games.ring.previous')} onClick={() => turn(-1)}>
              <ChevronIcon size={20} />
            </button>
            <button type="button" className="gp-ring-arrow gp-ring-arrow--ahead" aria-label={t('games.ring.next')} onClick={() => turn(1)}>
              <ChevronIcon size={20} />
            </button>
          </>
        )}
      </div>

      {children}

      {/* Every game's cover in a row: where the ring stands, and a way straight to any game. */}
      {count > 1 && (
        <div className="gp-ring-index">
          {games.map((g, i) => (
            <button
              key={g.id}
              type="button"
              className={`gp-ring-dot hue-${gameEmblemHue(g.id)}${i === front ? ' is-front' : ''}`}
              aria-label={`${place(i)}: ${g.name}`}
              aria-current={i === front ? 'true' : undefined}
              onClick={() => bring(i)}
            >
              <GameArt game={g.id} size={28} />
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
