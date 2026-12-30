import { Fragment, useMemo } from 'react';
import {
  GARDEN_SCENE_HEIGHT,
  GARDEN_SCENE_WIDTH,
  GARDEN_SHADOW_ALPHA,
  GARDEN_THEME_KINDS,
  cloudsBox,
  cloudsPicture,
  gardenCamera,
  gardenPlacesLaid,
  hillBox,
  hillPicture,
  layOutGarden,
  type GardenBox,
  type GardenKey,
  type GardenLevel,
  type GardenPictureName,
} from '@kurda/shared';
import { GemIcon } from '../components/icons';
import { pictureUrl } from './pictures';

/**
 * A garden as a picture, painted from the same pictures and laid out by the same shared rules as the app's: the hill at
 * its size of land, what stands on it with its shadows, back to front, and the clouds. The front page shows how a garden
 * grows with it; tending one is the app's.
 */
export interface SceneThing {
  kind: GardenKey;
  u: number;
  v: number;
  stage: 0 | 1 | 2;
  /** gems wait to be picked, shown by a sign over it */
  ready: boolean;
}

/** A box of the scene's own units as a place in it, whatever width it is drawn at. */
function placed(box: GardenBox): { left: string; top: string; width: string; height: string } {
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

/** What stands outside the garden's own land: the hut, the stall and the apple tree. */
const PLACES = gardenPlacesLaid(null);

function Layer({ picture, box, className }: { picture: GardenPictureName; box: GardenBox; className?: string }): React.JSX.Element {
  return <img className={`garden-layer${className ? ` ${className}` : ''}`} src={pictureUrl(picture)} alt="" style={placed(box)} draggable={false} />;
}

export function GardenScene({ level, things, label }: { level: GardenLevel; things: readonly SceneThing[]; label: string }): React.JSX.Element {
  const laid = useMemo(() => layOutGarden(things), [things]);
  return (
    <div className="garden-scene" style={{ background: GARDEN_THEME_KINDS.default.sky }} role="img" aria-label={label}>
      <div className="garden-camera" style={framed(level)}>
        <Layer picture={hillPicture(level, 'default')} box={hillBox(level, 'default')} />
        {laid.map((p, i) => p.ground && <Layer key={i} picture={p.ground.picture} box={p.ground.box} />)}
        <div className="garden-shadows" style={{ opacity: GARDEN_SHADOW_ALPHA }}>
          {[...PLACES, ...laid].map((p, i) => p.shadow && <Layer key={i} picture={p.shadow.picture} box={p.shadow.box} />)}
        </div>
        {laid.map((p, i) => (
          <Fragment key={i}>
            <Layer picture={p.picture} box={p.box} />
            {p.thing.ready && (
              <span className="garden-layer" style={placed(p.box)}>
                <span className="garden-ready">
                  <GemIcon size={14} />
                </span>
              </span>
            )}
          </Fragment>
        ))}
        {PLACES.map((p) => (
          <Layer key={p.place} picture={p.picture} box={p.box} />
        ))}
        <Layer picture={cloudsPicture('default')} box={cloudsBox('default')} className="garden-clouds" />
      </div>
    </div>
  );
}
