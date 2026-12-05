import { useMemo, useRef, useState } from 'react';
import type { RoyalLoopPicture } from '@kurda/shared';
import { loopCss, partStyle } from '../gifts/GiftLoop';
import { useGiftLoopTurn, useLoopSight } from '../gifts/loopStage';
import './royal-loop.css';

/** The keyframes' family name, apart from every gift's. */
const ID = 'royal-velvet';

/**
 * The royal velvet's living round (shared art/royal-loop.ts) over its still: a stage covering the banner exactly as the
 * still's `object-fit: cover` does, its parts placed on it in shares of the still's grid and played by keyframes on
 * transform and opacity alone. The parts are fetched once the banner has been on screen; they show only once all are
 * in and the banner has a turn among the page's living pictures (gifts/loopStage.ts), and a part that cannot be had
 * leaves the still alone. Every part starts the round unseen, so stopping and starting cannot be seen. Decorative.
 */
export function RoyalLoop({ picture }: { picture: RoyalLoopPicture }): React.JSX.Element {
  const root = useRef<HTMLSpanElement>(null);
  const { share, seen } = useLoopSight(root);
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const ready = !failed && loaded >= picture.layers.length;
  const playing = useGiftLoopTurn(ready && share > 0, share);
  const css = useMemo(() => loopCss(ID, picture.loop), [picture]);
  const onLoad = (): void => setLoaded((n) => n + 1);
  const onError = (): void => setFailed(true);

  return (
    <span ref={root} className="royal-loop" aria-hidden="true" data-playing={playing ? 'true' : 'false'}>
      {seen && !failed && (
        <span className="royal-loop-stage">
          <style href={`gift-loop-${ID}`} precedence="default">
            {css}
          </style>
          {picture.layers.map(({ layer, src }) => (
            <img
              key={layer.name}
              className="royal-loop-part"
              data-layer={layer.name}
              src={src}
              alt=""
              decoding="async"
              style={partStyle(ID, layer, picture.frame)}
              onLoad={onLoad}
              onError={onError}
            />
          ))}
        </span>
      )}
    </span>
  );
}
