import type { PickedPicture } from './picked';

/**
 * A photo made with two cameras for a page of the post being written. The camera is a page of its own over the
 * composer, which hears here what came of it.
 */
type Listener = (pictures: readonly PickedPicture[]) => void;

const listeners = new Set<Listener>();

export function givePagePictures(pictures: readonly PickedPicture[]): void {
  for (const l of listeners) l(pictures);
}

/** Hear of a photo made for a page. Returns how to stop. */
export function onPagePictures(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
