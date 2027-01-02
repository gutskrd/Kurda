import { front } from '../../modules/hevalo-front';

/**
 * Keeps an iPhone from laying its haze along the top and foot of a list whose pages have grounds of their own: it is
 * painted in the app's look, a dark smear over a white page in a dark app.
 */
export function clearEdges(list: { getScrollableNode(): unknown } | null): void {
  const view = front ? list?.getScrollableNode() : null;
  if (typeof view === 'number') void front?.clearEdgesAsync(view);
}
