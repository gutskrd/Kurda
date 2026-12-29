import type { PickedPicture } from './picked';

/**
 * A picture made ready for its upload: no larger than the server has use for, and in a format it reads. A phone's photo
 * library hands over the original, which can be several times the server's limit; this makes the smaller copy that goes
 * up, sooner and without the place it was taken. The camera's own photos already fit and pass through.
 */

/** Longest edge sent, in pixels: as the camera takes them, a little more than the server keeps. */
export const LONGEST_SENT = 2048;
/** The same for a face or a group's picture, which the server keeps at 512. */
export const LONGEST_FACE = 1024;
/** A file heavier than this goes as a JPEG whatever it was; the server takes 5 MB. */
const HEAVY_BYTES = 4_000_000;
const READ_BY_SERVER: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function readyToSend(picture: PickedPicture, longest: number = LONGEST_SENT): Promise<PickedPicture> {
  const { uri, contentType, width = 0, height = 0, bytes = 0 } = picture;
  const large = Math.max(width, height) > longest;
  const heavy = bytes > HEAVY_BYTES;
  if (READ_BY_SERVER.has(contentType) && !large && !heavy) return picture;
  try {
    const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
    const work = ImageManipulator.manipulate(uri);
    if (large) work.resize(width >= height ? { width: longest } : { height: longest });
    const made = await work.renderAsync();
    // A PNG may be a cut-out, so it stays one.
    const png = contentType === 'image/png' && !heavy;
    const saved = await made.saveAsync({ compress: 0.85, format: png ? SaveFormat.PNG : SaveFormat.JPEG });
    made.release();
    work.release();
    return { ...picture, bytes: undefined, uri: saved.uri, contentType: png ? 'image/png' : 'image/jpeg', width: saved.width, height: saved.height };
  } catch {
    // The original goes up instead; the server says so if it cannot use it.
    return picture;
  }
}
