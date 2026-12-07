import sharp, { type OverlayOptions } from 'sharp';
import { signatureLayout, signatureSvg, type SignatureLayout } from '@kurda/shared';

/**
 * The mark on a picture its poster made: the Hevalo deer and whose picture it is. Burned in on the server, as the
 * picture is encoded, since a client-applied mark could be left off; a picture posted as not their own goes without it. Its size and layout live in
 * shared, where the photo editor reads them to shade the same corner.
 */

export interface SignatureOptions {
  /** the handle, without the @ */
  username: string;
  /** the picture this will sit on */
  width: number;
  height: number;
}

function draw(layout: SignatureLayout, username: string): Promise<Buffer> {
  return sharp(Buffer.from(signatureSvg(layout, username))).png().toBuffer();
}

/** A transparent PNG of the signature sized for this picture. */
export function renderSignature(opts: SignatureOptions): Promise<Buffer> {
  return draw(signatureLayout(opts.width, opts.height, opts.username), opts.username);
}

/**
 * The signature as drawn onto a picture of this size before it is encoded (imageProcess `mark`), or why it is left off:
 * a picture too small to mark, or a handle too long for it. The caller logs the reason; the picture goes unsigned.
 */
export async function signatureOverlay(
  width: number,
  height: number,
  username: string,
): Promise<{ ok: true; overlay: OverlayOptions } | { ok: false; reason: string }> {
  if (width < 80 || height < 60) return { ok: false, reason: 'picture too small to sign' };
  const layout = signatureLayout(width, height, username);
  // a signature wider than the picture would be cropped into nonsense
  if (layout.w > width * 0.9) return { ok: false, reason: 'signature wider than the picture' };
  try {
    return { ok: true, overlay: { input: await draw(layout, username), left: layout.x, top: layout.y } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'unknown' };
  }
}
