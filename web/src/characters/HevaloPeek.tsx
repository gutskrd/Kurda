import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { PEEK_PLACE, PEEK_POP, PEEK_VIEW, peekArt } from '@kurda/shared';
import { prefersReducedMotion } from '../lib/motion';
import { SpeakingCharacter, type CharacterReaction } from './SpeakingCharacter';
import { usePeekMotion } from './usePeekMotion';
import './characters.css';

/** The share of his coming through at which he is through enough to cheer. */
const GLAD_AT = 0.55;

/** The front page's bigger entrance: when it starts, how long the page takes to burst open, and how long he takes to spring out. */
const BURST = { delayMs: 260, tearMs: 640, ms: 980 } as const;

/**
 * The scraps of page flung out as it bursts: the way each flies (degrees from the reading direction, upward negative),
 * how far as a share of the picture's height, how far it spins, and its size.
 */
const SCRAPS: ReadonlyArray<{ angle: number; far: number; spin: number; size: number }> = [
  { angle: -168, far: 0.62, spin: -240, size: 0.1 },
  { angle: -146, far: 0.7, spin: 170, size: 0.075 },
  { angle: -120, far: 0.66, spin: -150, size: 0.085 },
  { angle: -62, far: 0.68, spin: 210, size: 0.07 },
  { angle: -36, far: 0.72, spin: -280, size: 0.1 },
  { angle: -12, far: 0.6, spin: 150, size: 0.08 },
  { angle: -186, far: 0.5, spin: 130, size: 0.065 },
];

/**
 * Hevalo's head poking through a torn page (shared `peekArt`), laid as on the phone: his shadows on the page, what
 * lies behind him, him cut off at the tear's foot, what is on our side of him, then the shade under his chin. As it
 * appears the tear bursts open and he comes out of the dark toward us on a spring, his shadow sliding down the page,
 * cheering as he comes through; under Reduce Motion or with `pop` off he is simply there. On a phone he leans with its
 * tilt and turns his head as it swings round (usePeekMotion). Resting, he dozes there: eyes shut, no blinks, glances or cheer. The tear is drawn for light and
 * dark; `flip` mirrors the whole picture. Decorative, since the words beside him say everything. With `burst`, as on the
 * front page, the entrance is bigger: the page bursts open, scraps of it fly and he springs out past where he settles.
 */
export function HevaloPeek({
  size,
  reaction = null,
  resting = false,
  flip = false,
  pop = true,
  still = false,
  burst = false,
  className,
}: {
  /** The picture's height in pixels; its width follows. */
  size: number;
  reaction?: CharacterReaction | null;
  resting?: boolean;
  flip?: boolean;
  /** He rises through the tear as it appears; false, he is already there. */
  pop?: boolean;
  /** Drawn without blinks, glances or breath, for a picture that only decorates (an empty page), as on the phone. */
  still?: boolean;
  /** The bigger entrance, kept out of sight until `pop` turns on; it plays even when he is `still` afterwards. */
  burst?: boolean;
  className?: string;
}): React.JSX.Element {
  const id = `hp${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  // Under Reduce Motion at mount he is simply there; the stylesheet keeps him still if it is turned on later.
  const [calm] = useState(prefersReducedMotion);
  const rising = pop && !calm && (burst || !still);
  const waiting = burst && !pop && !calm;
  const timing = burst ? BURST : PEEK_POP;
  const root = useRef<HTMLSpanElement>(null);
  usePeekMotion(root, true, flip);
  const art = useMemo(() => ({ light: peekArt({ idPrefix: `${id}l` }), dark: peekArt({ dark: true, idPrefix: `${id}d` }) }), [id]);
  // Through the page, he cheers as the spring settles, unless the page has a reaction of its own for him.
  const [glad, setGlad] = useState<CharacterReaction | null>(null);
  useEffect(() => {
    if (!rising || resting) return;
    const wait = window.setTimeout(() => setGlad('cheer'), timing.delayMs + timing.ms * GLAD_AT);
    return () => window.clearTimeout(wait);
  }, [rising, resting, timing]);

  const { figure, cut, fall } = PEEK_PLACE;
  const at = ({ x, y }: { x: number; y: number }): string => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`;
  const style = {
    width: (size * PEEK_VIEW.w) / PEEK_VIEW.h,
    height: size,
    '--peek-cut': `${cut * 100}%`,
    '--peek-fall': `${(fall * size * 0.85).toFixed(1)}px`,
    '--peek-tear-at': at(PEEK_PLACE.tear),
    '--peek-cast-at': at(PEEK_PLACE.castPivot),
    '--peek-ears-at': at(PEEK_PLACE.earsPivot),
    '--peek-tear-from': PEEK_POP.tearFrom,
    '--peek-from': PEEK_POP.from,
    '--peek-tear-ms': `${timing.tearMs}ms`,
    '--peek-pop-ms': `${timing.ms}ms`,
    '--peek-pop-delay': `${timing.delayMs}ms`,
  } as React.CSSProperties;
  const layer = (part: 'cast' | 'castEars' | 'back' | 'front' | 'shadow') => (
    <>
      <span className={`hevalo-peek-art is-light is-${kebab(part)}`} dangerouslySetInnerHTML={{ __html: art.light[part] }} />
      <span className={`hevalo-peek-art is-dark is-${kebab(part)}`} dangerouslySetInnerHTML={{ __html: art.dark[part] }} />
    </>
  );
  return (
    <span
      className={`hevalo-peek${rising ? ' is-popping' : ''}${rising && burst ? ' is-bursting' : ''}${waiting ? ' is-waiting' : ''}${flip ? ' is-mirrored' : ''}${className ? ` ${className}` : ''}`}
      style={style}
      ref={root}
      aria-hidden="true"
      data-testid="hevalo-peek"
    >
      {layer('cast')}
      {layer('castEars')}
      {layer('back')}
      {/* Behind him, so a scrap crossing his face never hides it. */}
      {rising && burst && (
        <span className="hevalo-peek-scraps" style={{ left: `${PEEK_PLACE.tear.x * 100}%`, top: `${PEEK_PLACE.tear.y * 100}%` }}>
          {SCRAPS.map((scrap, i) => {
            const rad = (scrap.angle * Math.PI) / 180;
            const way = flip ? -1 : 1;
            const from = size * 0.26;
            const to = size * scrap.far;
            const bit = {
              '--scrap-x0': `${(way * Math.cos(rad) * from).toFixed(1)}px`,
              '--scrap-y0': `${(Math.sin(rad) * from * 0.6).toFixed(1)}px`,
              '--scrap-x': `${(way * Math.cos(rad) * to).toFixed(1)}px`,
              '--scrap-y': `${(Math.sin(rad) * to).toFixed(1)}px`,
              '--scrap-spin': `${scrap.spin}deg`,
              '--scrap-size': `${(scrap.size * size).toFixed(1)}px`,
              '--scrap-at': `${i * 18}ms`,
            } as React.CSSProperties;
            return <i key={i} style={bit} />;
          })}
        </span>
      )}
      {/* Cut off at the tear's foot only; an ear or antler may reach past the picture's top and sides. */}
      <span className="hevalo-peek-cut">
        <span
          className="hevalo-peek-place"
          style={{
            left: `${figure.left * 100}%`,
            top: `${figure.top * 100}%`,
            width: `${figure.width * 100}%`,
            height: `${figure.height * 100}%`,
            transformOrigin: at(PEEK_PLACE.pivot),
          }}
        >
          <SpeakingCharacter
            speaker="hevalo"
            audio={null}
            crop="head"
            size={figure.height * size}
            decorative
            mirrored={flip}
            reaction={reaction ?? (resting ? null : glad)}
            resting={resting}
            still={still}
            turnable
          />
        </span>
      </span>
      {layer('front')}
      {layer('shadow')}
    </span>
  );
}

/** A layer's name as its class: `castEars` is `cast-ears`. */
const kebab = (name: string): string => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
