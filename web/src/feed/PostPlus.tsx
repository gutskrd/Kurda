import { useCompose } from './compose';

/**
 * The "+" in the middle of the phone's bar of places: it opens the composer straight away from any page, as the phone
 * app's tab bar does (feed/compose.tsx).
 */
export function PostPlus({ label, children }: { label: string; children: React.ReactNode }): React.JSX.Element {
  const compose = useCompose();
  return (
    <button
      type="button"
      className="places-link places-post"
      aria-label={label}
      aria-haspopup="dialog"
      onPointerEnter={compose.preload}
      onFocus={compose.preload}
      onClick={() => compose.open()}
    >
      {children}
    </button>
  );
}
