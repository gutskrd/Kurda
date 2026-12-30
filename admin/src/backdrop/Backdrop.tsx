import { useState, useSyncExternalStore } from 'react';
import { STORY_COVER_DIR, chatBackgroundPath } from '@kurda/shared';
import { artSrc } from '../shop/art';

/** Lalezar, the tulip field, from the website as the shop's pictures are: wide for a computer, tall for a phone. */
export const WIDE = artSrc(`${STORY_COVER_DIR}/made-15-lalezar.webp`)!;
export const TALL = artSrc(chatBackgroundPath('made-lalezar'))!;

/** Where the picture is: in full behind the sign-in, faint behind the console, or away (the light look stays plain). */
export type BackdropPlace = 'sign-in' | 'console' | 'away';

let place: BackdropPlace = 'sign-in';
const listeners = new Set<() => void>();

export function setBackdrop(next: BackdropPlace): void {
  if (place === next) return;
  place = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The page's backdrop: one of Hevalo's own backgrounds, hidden from assistive technology. */
export function Backdrop(): React.JSX.Element | null {
  const at = useSyncExternalStore(subscribe, () => place);
  return at === 'away' ? null : <Scene at={at} />;
}

/** It fades in once it has loaded; until then, or without it, the page's own dark is there. */
function Scene({ at }: { at: Exclude<BackdropPlace, 'away'> }): React.JSX.Element {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={`scene is-${at}${loaded ? ' is-in' : ''}`} aria-hidden="true">
      <picture>
        <source media="(orientation: portrait)" srcSet={TALL} />
        <img src={WIDE} alt="" draggable={false} onLoad={() => setLoaded(true)} />
      </picture>
    </div>
  );
}
