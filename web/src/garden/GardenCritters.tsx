import { useEffect, useRef, useState } from 'react';
import {
  CRITTER_PICTURE,
  CRITTER_SIZE,
  CRITTER_TIMES,
  GARDEN_ART_SCALE,
  GARDEN_PICTURES,
  GARDEN_SCENE_HEIGHT,
  GARDEN_SCENE_WIDTH,
  critterFacing,
  critterFlight,
  critterWait,
  nextCritter,
  type CritterSpot,
  type CritterVisit,
  type GardenPictureName,
} from '@kurda/shared';
import { pictureUrl } from './pictures';

/** How many points a flight is drawn through; enough for its curve and the bee's weave to read as smooth. */
const FLIGHT_POINTS = 24;

type Phase = 'in' | 'sit' | 'out';

/** A picture standing with its painted foot on the critter's point, sized in the scene's own units. */
function Frame({ name, className }: { name: GardenPictureName; className: string }): React.JSX.Element {
  const p = GARDEN_PICTURES[name];
  const unit = (n: number): string => `calc(${((n * CRITTER_SIZE) / GARDEN_ART_SCALE).toFixed(2)} * 100cqw / ${GARDEN_SCENE_WIDTH})`;
  return (
    <img
      className={className}
      src={pictureUrl(name)}
      alt=""
      draggable={false}
      style={{ width: unit(p.w), height: unit(p.h), left: `calc(-1 * ${unit(p.x)})`, top: `calc(-1 * ${unit(p.y)})` }}
    />
  );
}

const at = ([x, y]: [number, number]): { left: string; top: string } => ({ left: `${(x / GARDEN_SCENE_WIDTH) * 100}%`, top: `${(y / GARDEN_SCENE_HEIGHT) * 100}%` });

/**
 * The bee and the sparrow that come and go over the garden, one at a time: it flies in to the thing it chose, stays a
 * while (a sparrow turning round once), and flies off. Nothing comes while `quiet` holds or the page is hidden, and one
 * already here leaves once it has landed if the learner gets busy or its perch goes. Kept `still`, a critter fades in and out where it
 * sits. Painted over everything that stands, under the hour's light; it is never in the way of a tap.
 */
export function GardenCritters({ spots, quiet, still }: { spots: readonly CritterSpot[]; quiet: boolean; still: boolean }): React.JSX.Element | null {
  const [visit, setVisit] = useState<CritterVisit | null>(null);
  const [phase, setPhase] = useState<Phase>('in');
  const [turned, setTurned] = useState(false);
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.visibilityState === 'hidden');
  const el = useRef<HTMLSpanElement>(null);
  const spotsNow = useRef(spots);
  spotsNow.current = spots;
  const first = useRef(true);

  useEffect(() => {
    const seen = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, []);

  // The next visit, after a wait, while the garden is calm and seen.
  useEffect(() => {
    if (visit || quiet || hidden) return;
    const timer = window.setTimeout(() => {
      const next = nextCritter(spotsNow.current, Math.random, still);
      first.current = false;
      if (!next) return;
      setTurned(false);
      setPhase('in');
      setVisit(next);
    }, critterWait(first.current, Math.random()));
    return () => window.clearTimeout(timer);
  }, [visit, quiet, hidden, still]);

  // One that has landed leaves when the learner gets busy, the page is hidden or its perch is gone; one still flying in lands first.
  const perchGone = visit !== null && !spots.some((s) => s.thing.id === visit.id);
  useEffect(() => {
    if (visit && phase === 'sit' && (quiet || hidden || perchGone)) setPhase('out');
  }, [visit, phase, quiet, hidden, perchGone]);

  // Its stay: half of it facing one way and half the other, for a sparrow, then away.
  useEffect(() => {
    if (!visit || phase !== 'sit') return;
    const turn = visit.critter === 'sparrow' && !still ? window.setTimeout(() => setTurned(true), visit.stay / 2) : 0;
    const leave = window.setTimeout(() => setPhase('out'), visit.stay);
    return () => {
      window.clearTimeout(turn);
      window.clearTimeout(leave);
    };
  }, [visit, phase, still]);

  // The flight in or out, or the fade where it sits.
  useEffect(() => {
    const node = el.current;
    if (!visit || !node || phase === 'sit') return;
    const done = () => {
      if (phase === 'in') setPhase('sit');
      else setVisit(null);
    };
    if (typeof node.animate !== 'function') {
      done();
      return;
    }
    const perch = at([visit.x, visit.y]);
    const animation = still
      ? node.animate([{ ...perch, opacity: phase === 'in' ? 0 : 1 }, { ...perch, opacity: phase === 'in' ? 1 : 0 }], { duration: CRITTER_TIMES.fade, fill: 'forwards' })
      : node.animate(
          Array.from({ length: FLIGHT_POINTS + 1 }, (_, i) => ({ ...at(critterFlight(visit, phase, i / FLIGHT_POINTS)), opacity: 1 })),
          { duration: CRITTER_TIMES.fly[visit.critter], easing: phase === 'in' ? 'cubic-bezier(0.2, 0.6, 0.35, 1)' : 'cubic-bezier(0.55, 0, 0.8, 0.4)', fill: 'forwards' },
        );
    animation.onfinish = done;
    return () => {
      animation.onfinish = null;
    };
  }, [visit, phase, still]);

  if (!visit) return null;
  const flying = phase !== 'sit' && !still;
  const facing = flying ? critterFacing(visit, phase) : (phase === 'sit' && turned ? -critterFacing(visit, 'in') : critterFacing(visit, 'in'));
  const kind = `garden-critter is-${visit.critter}${flying ? ' is-flying' : ''}${still ? ' is-still' : ''}${facing > 0 ? ' is-turned' : ''}`;
  return (
    <span className="garden-critters" aria-hidden="true">
      <span ref={el} className={kind} style={at([visit.x, visit.y])}>
        {visit.critter === 'bee' ? (
          <Frame name={CRITTER_PICTURE.bee} className="garden-critter-frame" />
        ) : flying ? (
          <>
            <Frame name={CRITTER_PICTURE.sparrowUp} className="garden-critter-frame is-up" />
            <Frame name={CRITTER_PICTURE.sparrowDown} className="garden-critter-frame is-down" />
          </>
        ) : (
          <Frame name={CRITTER_PICTURE.sparrow} className="garden-critter-frame" />
        )}
      </span>
    </span>
  );
}
