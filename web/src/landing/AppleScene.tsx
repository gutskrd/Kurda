import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  PATH_APPLE_AT,
  PATH_APPLE_REACH,
  PATH_SCENES,
  PATH_SCENE_BOX,
  PATH_SCENE_SPRITE_BOX,
  characterArt,
  cropBox,
  localeDir,
  pathScenePropSvg,
  pathSceneSpriteSvg,
  sampleKeys,
  sceneBeat,
  sceneBeatMs,
  type PathSceneSprite,
} from '@kurda/shared';
import { Character } from '../characters/Character';
import { useLocale } from '../i18n/I18nProvider';
import { prefersReducedMotion, useInFront } from '../lib/motion';
import './apple.css';

/**
 * The road's apple scene, drawn and timed by the shared scene as in the app: Hevalo leans in from the page's edge under an
 * apple bough and eats, bite by bite, the bough giving as he tugs, until he is down to the core and a new apple grows.
 * Beats come a little sooner or later each time. A tap gets a little moment of its own: he offers his apple, then hiccups,
 * by turns. It is all for the eye and hidden from screen readers; it plays only while seen and holds still under Reduce
 * Motion.
 */
const LAYOUT = PATH_SCENES.apple;
const FACE = characterArt('hevalo');
const FRAME = cropBox(FACE, LAYOUT.actor.crop);
const HEVALO = { h: LAYOUT.actor.h, w: (LAYOUT.actor.h * FRAME.w) / FRAME.h };
const HANG = { x: PATH_APPLE_AT.x - PATH_SCENE_SPRITE_BOX['apple-0'].w / 2, y: PATH_APPLE_AT.y };
const ROOT = LAYOUT.gives.bough!;

/** A track of shared keys sampled finely, so an eased track moves alike here and on the phone. */
const FRAMES = Array.from({ length: 49 }, (_, i) => i / 48);
const sampled = (keys: readonly (readonly [number, number])[]): number[] => FRAMES.map((t) => sampleKeys(keys, t));

/** A drawing of the scene, at its place; its markup is made once per input. */
function Sprite({ sprite, x, y, className, delay }: { sprite: PathSceneSprite; x: number; y: number; className?: string; delay?: number }): React.JSX.Element {
  const box = PATH_SCENE_SPRITE_BOX[sprite];
  const prefix = `fps${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const markup = useMemo(() => ({ __html: pathSceneSpriteSvg({ sprite, dark: false, idPrefix: prefix }) }), [sprite, prefix]);
  return <span className={className} style={{ left: x, top: y, width: box.w, height: box.h, animationDelay: delay ? `${delay}ms` : undefined }} dangerouslySetInnerHTML={markup} />;
}

function Prop({ prop }: { prop: string }): React.JSX.Element {
  const box = LAYOUT.back[prop] ?? LAYOUT.front[prop]!;
  const prefix = `fpp${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const markup = useMemo(() => ({ __html: pathScenePropSvg({ scene: 'apple', prop, dark: false, idPrefix: prefix }) }), [prop, prefix]);
  return <span style={{ left: box.x, top: box.y, width: box.w, height: box.h }} dangerouslySetInnerHTML={markup} />;
}

/** The props on one side of him: those that hang from the bough turn with it, the rest stand still. */
const gives = (prop: string): boolean => prop in LAYOUT.gives;
const still = (props: object): string[] => Object.keys(props).filter((p) => !gives(p));
const hanging = (props: object): string[] => Object.keys(props).filter(gives);

export function AppleScene(): React.JSX.Element {
  const flip = localeDir(useLocale()) === 'rtl';
  const [reduce] = useState(prefersReducedMotion);
  const root = useRef<HTMLSpanElement>(null);
  const hevalo = useRef<HTMLSpanElement>(null);
  const moving = useInFront(root) && !reduce;
  const [beat, setBeat] = useState(0);
  const [tap, setTap] = useState({ count: 0, beat: -1 });
  useEffect(() => {
    if (!moving) return;
    const id = window.setTimeout(() => setBeat((b) => b + 1), sceneBeatMs('apple', beat));
    return () => window.clearTimeout(id);
  }, [moving, beat]);
  const now = sceneBeat('apple', beat);
  // The bite shows as his teeth close on it, partway through his reach.
  const [bitten, setBitten] = useState(now.bites);
  useEffect(() => {
    if (!moving || !now.crumbs) {
      setBitten(now.bites);
      return;
    }
    const id = window.setTimeout(() => setBitten(now.bites), PATH_APPLE_REACH.ms * PATH_APPLE_REACH.biteAt);
    return () => window.clearTimeout(id);
  }, [moving, now.bites, now.crumbs]);
  // Each bite: he draws back, stretches in to the apple and bites, and the bough gives as he tugs.
  useEffect(() => {
    const head = hevalo.current;
    if (!moving || !now.crumbs || typeof head?.animate !== 'function') return;
    const [stretch, turn, tug] = [sampled(PATH_APPLE_REACH.stretch), sampled(PATH_APPLE_REACH.turn), sampled(PATH_APPLE_REACH.tug)];
    const once = { duration: PATH_APPLE_REACH.ms };
    const moves = [
      head.animate(FRAMES.map((offset, i) => ({ offset, transform: `rotate(${LAYOUT.actor.lean + turn[i]!}deg) scaleY(${stretch[i]})` })), once),
      ...[...root.current!.querySelectorAll('.fp-apple-bough')].map((b) => b.animate(FRAMES.map((offset, i) => ({ offset, transform: `rotate(${tug[i]}deg)` })), once)),
    ];
    return () => moves.forEach((m) => m.cancel());
  }, [moving, beat, now.crumbs]);
  // A tap's moment lasts until the next beat, whose act then follows.
  const tapped = tap.count > 0 && tap.beat === beat ? (tap.count % 2 === 1 ? 'offer' : 'hiccup') : null;
  const cue = tapped ? ({ act: tapped, at: -tap.count } as const) : now.act ? { act: now.act, at: beat } : null;
  const bough = (children: React.ReactNode): React.JSX.Element => (
    <span className="fp-apple-bough" style={{ transformOrigin: `${ROOT.x}px ${ROOT.y}px` }}>
      {children}
    </span>
  );
  return (
    // Cut off at the edge and its foot as on the road, but for the way his body runs on below to leave by the edge.
    <span className="fp-apple-edge" aria-hidden="true" style={{ clipPath: `inset(0 0 -${LAYOUT.below}px 0)` }}>
      {/* Drawn for the left edge; at the right one it is mirrored, so he always leans in toward the page. */}
      <span ref={root} className={`fp-apple-stage${flip ? ' is-flipped' : ''}${moving ? ' is-moving' : ''}`} style={{ width: PATH_SCENE_BOX.w, height: PATH_SCENE_BOX.h }}>
        {still(LAYOUT.back).map((p) => <Prop key={p} prop={p} />)}
        {bough(hanging(LAYOUT.back).map((p) => <Prop key={p} prop={p} />))}
        <span
          ref={hevalo}
          className="fp-apple-hevalo"
          style={{ left: LAYOUT.actor.ax - HEVALO.w / 2, top: LAYOUT.actor.ay - HEVALO.h, width: HEVALO.w, height: HEVALO.h, transform: `rotate(${LAYOUT.actor.lean}deg)` }}
        >
          <Character who="hevalo" crop={LAYOUT.actor.crop} size={HEVALO.h} cue={cue} />
        </span>
        {bough(
          <>
            {hanging(LAYOUT.front).map((p) => <Prop key={p} prop={p} />)}
            {now.growing ? (
              <>
                <Sprite key={`core${beat}`} sprite="core" {...HANG} className="is-dropping" />
                <Sprite key={`new${beat}`} sprite="apple-0" {...HANG} className="is-growing" />
              </>
            ) : (
              <Sprite
                key={tapped === 'offer' ? `offer${tap.count}` : 'apple'}
                sprite={bitten >= 5 ? 'core' : (`apple-${bitten}` as PathSceneSprite)}
                {...HANG}
                className={tapped === 'offer' ? 'is-offered' : undefined}
              />
            )}
          </>,
        )}
        {still(LAYOUT.front).map((p) => <Prop key={p} prop={p} />)}
        {now.crumbs && <Sprite key={`crumbs${beat}`} sprite="crumbs" x={PATH_APPLE_AT.x - 10} y={PATH_APPLE_AT.y + 30} className="is-falling" delay={Math.round(PATH_APPLE_REACH.ms * PATH_APPLE_REACH.biteAt)} />}
        {tapped === 'hiccup' && <Sprite key={`hic${tap.count}`} sprite="hic" x={30} y={40} className="is-rising" />}
        <button type="button" className="fp-apple-hit" tabIndex={-1} style={{ height: PATH_SCENE_BOX.h - 30 }} onClick={() => setTap((t) => ({ count: t.count + 1, beat }))} />
      </span>
    </span>
  );
}
