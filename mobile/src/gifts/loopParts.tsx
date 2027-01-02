import { useMemo, type ReactNode } from 'react';
import type { ViewStyle } from 'react-native';
import type { GiftLoopLayer } from '@kurda/shared';
import { Endless } from '../theme/Endless';
import { Picture } from '../theme/Picture';
import { beginning, keyed } from '../theme/round';
import { pointOrigin } from '../theme/turnPoint';

/**
 * The pieces every living picture on the phone is played with (shared art/gift-loop.ts): each part is a picture of its
 * own, moved along its keys without end while the whole plays, and standing on the round's first frame, which is the
 * still, while it does not. `unit` is points per frame unit, so the same keys hold for a gift's 120-unit square and a
 * background's grid.
 */

interface PartProps {
  layer: GiftLoopLayer;
  unit: number;
  playing: boolean;
}

/** One layer in its own box over the frame, moved, turned and scaled about its origin along its keys. */
export function LoopPart({ src, onLoad, onError, ...part }: PartProps & { src: string; onLoad: () => void; onError: () => void }): React.JSX.Element {
  const [, , w, h] = part.layer.box;
  return (
    <MovingPart {...part}>
      <Picture uri={src} style={{ width: w * part.unit, height: h * part.unit }} onLoad={onLoad} onError={onError} />
    </MovingPart>
  );
}

/** The place and the movement of one layer, around whatever draws it. */
export function MovingPart({ layer, unit, playing, children }: PartProps & { children: ReactNode }): React.JSX.Element {
  const round = useMemo(() => {
    const keys = layer.keys.map(({ at, x, y, rot, sx, sy, o }) => ({ at, x: x * unit, y: y * unit, turn: rot, scaleX: sx, scaleY: sy, opacity: o }));
    return keyed(layer.ms, keys, { plane: layer.plane });
  }, [layer, unit]);
  const [x, y, w, h] = layer.box;
  const [ox, oy] = layer.origin;
  const place: ViewStyle = { position: 'absolute', left: x * unit, top: y * unit, width: w * unit, height: h * unit, transformOrigin: pointOrigin((ox - x) * unit, (oy - y) * unit) };
  return (
    <Endless round={round} on={playing} about={[(ox - x) / w, (oy - y) / h]} style={[place, beginning(round)]} pointerEvents="none">
      {children}
    </Endless>
  );
}
