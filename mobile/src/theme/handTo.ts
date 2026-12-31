import type { Ref } from 'react';

/** Gives a view, or its going, to a ref somebody else handed in, whichever of the two kinds it is. */
export function handTo<T>(ref: Ref<T> | undefined, view: T | null): void {
  if (typeof ref === 'function') ref(view);
  else if (ref) ref.current = view;
}
