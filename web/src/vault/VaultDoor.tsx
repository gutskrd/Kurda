import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { VAULT_DOOR_PARTS, vaultDoorDrawing, vaultDoorSvg, vaultOpenPlay, type VaultDoorLayer, type VaultDoorPart } from '@kurda/shared';
import { boxKeyframe } from '../gifts/GiftBox';
import { useSvgId } from '../gifts/useSvgId';
import { playsMotion } from '../lib/motion';

const pct = (v: number, of: number): string => `${Math.round((v / of) * 100000) / 1000}%`;

/** A layer's place on the stage, and the point it turns about, as shares of its own box. */
function placeOf(layer: VaultDoorLayer, [px, py]: readonly [number, number]): CSSProperties {
  const { x, y, w, h } = layer.box;
  return { left: pct(x, 120), top: pct(y, 120), width: pct(w, 120), height: pct(h, 120), transformOrigin: `${pct(px - x, w)} ${pct(py - y, h)}` };
}

const layerSvg = ({ box: { x, y, w, h }, markup }: VaultDoorLayer): string =>
  `<svg viewBox="${x} ${y} ${w} ${h}" width="100%" height="100%" focusable="false">${markup}</svg>`;

/**
 * Xezîne's door (shared art/vault-door.ts), decorative beside the words that name it. `locked` hangs it on the member's
 * padlock; `open` stands it open on the room, and with `play` the latch lifts and the leaves swing in first, once, as the
 * vault is entered. Under Reduce Motion the open door only fades in.
 */
export function VaultDoor({
  state,
  size,
  play = false,
  fluid = false,
  className,
}: {
  state: 'locked' | 'open';
  /** the size it is drawn for, in pixels */
  size: number;
  play?: boolean;
  /** sized by the stylesheet (`className`) rather than by `size`, as a head that shrinks on a phone is */
  fluid?: boolean;
  className?: string;
}): React.JSX.Element {
  const id = useSvgId('vd');
  const [moving] = useState(() => play && state === 'open' && playsMotion());
  const still = useMemo(() => (moving ? null : { __html: vaultDoorSvg({ state, size, title: '', idPrefix: id }) }), [moving, state, size, id]);
  const drawing = useMemo(() => (moving ? vaultDoorDrawing({ idPrefix: id }) : null), [moving, id]);
  const parts = useRef<Partial<Record<VaultDoorPart, HTMLSpanElement | null>>>({});

  useLayoutEffect(() => {
    if (!moving) return;
    const opening = vaultOpenPlay();
    const unit = size / 120;
    const runs: Animation[] = [];
    for (const part of VAULT_DOOR_PARTS) {
      const el = parts.current[part];
      if (el && typeof el.animate === 'function') runs.push(el.animate(opening.tracks[part].map((k) => boxKeyframe(k, unit)), { duration: opening.ms, fill: 'both' }));
    }
    return () => runs.forEach((r) => r.cancel());
  }, [moving, size]);

  const cls = `vault-door${state === 'open' && play && !moving ? ' is-fading' : ''}${className ? ` ${className}` : ''}`;
  return (
    <span className={cls} style={fluid ? undefined : { width: size, height: size }} aria-hidden="true" data-state={state}>
      {still ? (
        <span className="vault-door-still" dangerouslySetInnerHTML={still} />
      ) : (
        drawing &&
        VAULT_DOOR_PARTS.map((part) => (
          <span
            key={part}
            ref={(el) => void (parts.current[part] = el)}
            className="vault-door-part"
            data-part={part}
            style={placeOf(drawing.layers[part], drawing.pivots[part])}
            dangerouslySetInnerHTML={{ __html: layerSvg(drawing.layers[part]) }}
          />
        ))
      )}
    </span>
  );
}
