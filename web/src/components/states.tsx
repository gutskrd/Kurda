import { lazy, Suspense, type ComponentType } from 'react';

/**
 * Hevalo over an empty or failed state, as on the phone; loaded apart so the pages that never show one stay light. A
 * failed state is often a lost connection, so a picture that cannot arrive is left out rather than failing the page.
 */
const EmptyPicture = lazy(
  (): Promise<{ default: ComponentType<{ puzzled?: boolean }> }> => import('../characters/EmptyPicture').catch(() => ({ default: () => null })),
);

/** The picture, or until it loads a space of its size, so the words under it never move; also for pages of their own (NotFound). */
export function StateArt({ puzzled = false }: { puzzled?: boolean }): React.JSX.Element {
  return (
    <Suspense fallback={<span className="state-art" aria-hidden="true" />}>
      <EmptyPicture puzzled={puzzled} />
    </Suspense>
  );
}
