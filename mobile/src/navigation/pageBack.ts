/** A page's plain way back, and how the phone's own bar tells it from one that asks or goes elsewhere first. */

const plain = new WeakSet<() => void>();

/**
 * Back from a screen, only while it is the one in front. A second tap during the transition, or an exit that
 * arrives after a page was pushed over it, would otherwise close whichever screen is on top.
 */
export function backFrom(navigation: { isFocused(): boolean; goBack(): void }): () => void {
  const back = (): void => {
    if (navigation.isFocused()) navigation.goBack();
  };
  plain.add(back);
  return back;
}

/** Whether this does no more than leave the page, so the phone's own back button can stand in for it. */
export const isPlainBack = (back: () => void): boolean => plain.has(back);
