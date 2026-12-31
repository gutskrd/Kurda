import { useMemo } from 'react';
import { characterSvg, type CharacterId } from '@kurda/shared';

/** Whoever keeps a place below the garden, their face beside what they say: Xezo the shed, Hamo the shop, Hevalo the goals. */
export function Keeper({ who, children }: { who: CharacterId; children: React.ReactNode }): React.JSX.Element {
  const face = useMemo(() => ({ __html: characterSvg(who, { crop: 'head', width: 48, idPrefix: `garden-keeper-${who}`, title: '' }) }), [who]);
  return (
    <div className="garden-keeper">
      <span className="garden-keeper-face" aria-hidden="true" dangerouslySetInnerHTML={face} />
      <div className="garden-keeper-says">{children}</div>
    </div>
  );
}
