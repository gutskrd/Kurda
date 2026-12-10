import { useMemo, useState } from 'react';
import {
  GARDEN_SCENE_HEIGHT,
  GARDEN_SCENE_WIDTH,
  GARDEN_SHADOW_ALPHA,
  GARDEN_SIDE,
  cloudsBox,
  gardenCamera,
  hillBox,
  hillPicture,
  isOpen,
  layOutGarden,
  squareCorners,
  thingAt,
  type GardenBox,
  type GardenLevel,
  type GardenPictureName,
  type GardenSpot,
} from '@kurda/shared';
import { GemIcon, GiftIcon } from '../components/icons';

/** A thing the scene draws: where it stands and how it has grown, and its id when it can be tapped. */
export type SceneThing = GardenSpot & { id?: string; pays?: number };

/** The painted pictures are served beside the app. */
export const pictureUrl = (name: GardenPictureName): string => `/garden/${name}.webp`;

/** A box in scene units as a place on the scene, in hundredths of its width and height, so it scales with it. */
function placed(box: GardenBox): React.CSSProperties {
  return {
    left: `${(box.left / GARDEN_SCENE_WIDTH) * 100}%`,
    top: `${(box.top / GARDEN_SCENE_HEIGHT) * 100}%`,
    width: `${(box.width / GARDEN_SCENE_WIDTH) * 100}%`,
    height: `${(box.height / GARDEN_SCENE_HEIGHT) * 100}%`,
  };
}

/** The view of the scene as a move and a scale of the whole painting, so the view can glide when land opens. */
function framed(level: GardenLevel): React.CSSProperties {
  const view = gardenCamera(level);
  const zoom = GARDEN_SCENE_WIDTH / view.width;
  return { transform: `scale(${zoom}) translate(${(-view.left / GARDEN_SCENE_WIDTH) * 100}%, ${(-view.top / GARDEN_SCENE_HEIGHT) * 100}%)` };
}

/**
 * The garden on its hill above the clouds, drawn in the painting's layers: the hill with the land open, the soil beds,
 * every shadow at once (one layer at one alpha, so overlapping shadows do not darken), the things from the back to the
 * front, and the clouds in front, seen close while the garden is young. A thing that can be picked carries a small sign
 * with what it pays. Given `onThing`, each thing is a button for the keyboard and screen readers, while a pointer picks
 * the thing painted under it, so a tree behind another can still be tapped where it shows; given `onSquare`, the open
 * squares are drawn out to be chosen, for moving a thing.
 */
export function GardenScene({
  level,
  things,
  label,
  selected,
  grew,
  onThing,
  onSquare,
  thingLabel,
  squareLabel,
  className,
}: {
  level: GardenLevel;
  things: readonly SceneThing[];
  label: string;
  selected?: string | null;
  /** ids that have just grown, which spring up once */
  grew?: ReadonlySet<string>;
  onThing?: (id: string) => void;
  onSquare?: (u: number, v: number) => void;
  thingLabel?: (thing: SceneThing) => string;
  squareLabel?: (u: number, v: number) => string;
  className?: string;
}): React.JSX.Element {
  const laid = useMemo(() => layOutGarden(things), [things]);
  const [hover, setHover] = useState<string | null>(null);
  const picking = onThing && !onSquare;
  /** The thing under a pointer, from where it is on the painting. */
  const under = (e: React.MouseEvent<HTMLDivElement>): string | null => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return thingAt(laid, ((e.clientX - r.left) / r.width) * GARDEN_SCENE_WIDTH, ((e.clientY - r.top) / r.height) * GARDEN_SCENE_HEIGHT)?.id ?? null;
  };
  const squares = useMemo(() => {
    const out: Array<[number, number]> = [];
    for (let u = 0; u < GARDEN_SIDE; u++) for (let v = 0; v < GARDEN_SIDE; v++) if (isOpen(u, v, level)) out.push([u, v]);
    return out;
  }, [level]);

  return (
    <div className={`garden-scene${className ? ` ${className}` : ''}`} role="group" aria-label={label}>
      <div
        className={`garden-camera${picking && hover ? ' is-pointing' : ''}`}
        style={framed(level)}
        onClick={
          picking
            ? (e) => {
                // A click from the keyboard or on a sign comes from a thing's own button, which answers it.
                if ((e.target as Element).closest('button')) return;
                const id = under(e);
                if (id) onThing(id);
              }
            : undefined
        }
        onMouseMove={
          picking
            ? (e) => {
                const id = under(e);
                if (id !== hover) setHover(id);
              }
            : undefined
        }
        onMouseLeave={picking ? () => setHover(null) : undefined}
      >
        <img className="garden-layer" src={pictureUrl(hillPicture(level))} alt="" style={placed(hillBox(level))} draggable={false} />
        {laid.map((p, i) => p.bed && <img key={`bed-${p.thing.id ?? i}`} className="garden-layer" src={pictureUrl('bed')} alt="" style={placed(p.bed)} draggable={false} />)}
        <div className="garden-shadows" style={{ opacity: GARDEN_SHADOW_ALPHA }} aria-hidden="true">
          {laid.map((p, i) => p.shadow && <img key={`shadow-${p.thing.id ?? i}`} className="garden-layer" src={pictureUrl(p.shadow.picture)} alt="" style={placed(p.shadow.box)} draggable={false} />)}
        </div>
        {laid.map((p, i) => {
          const key = p.thing.id ?? `${p.thing.u},${p.thing.v},${i}`;
          const springs = p.thing.id !== undefined && grew?.has(p.thing.id);
          const picture = <img className={`garden-picture${springs ? ' is-growing' : ''}`} src={pictureUrl(p.picture)} alt="" draggable={false} />;
          // Gems to pick show a gem; a tree's crop with none shows the gift it may bring.
          const sign = p.thing.ready && (
            <span className="garden-ready" aria-hidden="true">
              {(p.thing.pays ?? 0) > 0 ? <GemIcon size={14} /> : <GiftIcon size={14} />}
            </span>
          );
          if (!onThing || !p.thing.id || onSquare)
            return (
              <span key={key} className="garden-thing" style={placed(p.box)} aria-hidden="true">
                {picture}
                {sign}
              </span>
            );
          const id = p.thing.id;
          return (
            <button
              key={key}
              type="button"
              className={`garden-thing is-tappable${selected === id ? ' is-selected' : ''}${hover === id ? ' is-hover' : ''}`}
              style={placed(p.box)}
              aria-label={thingLabel?.(p.thing)}
              aria-pressed={selected === id}
              onClick={() => onThing(id)}
            >
              {picture}
              {sign}
            </button>
          );
        })}
        <img className="garden-layer garden-clouds" src={pictureUrl('clouds')} alt="" style={placed(cloudsBox())} draggable={false} />
        {onSquare && (
          <svg className="garden-squares" viewBox={`0 0 ${GARDEN_SCENE_WIDTH} ${GARDEN_SCENE_HEIGHT}`} role="group">
            {squares.map(([u, v]) => (
              <polygon
                key={`${u},${v}`}
                className="garden-square"
                points={squareCorners(u, v)
                  .map(([x, y]) => `${x},${y}`)
                  .join(' ')}
                role="button"
                tabIndex={0}
                aria-label={squareLabel?.(u, v)}
                onClick={() => onSquare(u, v)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  onSquare(u, v);
                }}
              />
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}
