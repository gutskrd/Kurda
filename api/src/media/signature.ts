import sharp from 'sharp';
import { signatureLayout, signatureSvg, type SignatureLayout } from '@kurda/shared';

/**
 * The mark on a picture its poster made: the Hevalo deer and whose picture it is. Burned in on the server, since a
 * client-applied mark could be left off; a picture posted as not their own goes without it. Its size and layout live in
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

/** Puts the signature on a picture. Fails open, since losing an upload to a missing font is worse than a missing mark; the caller logs it. */
export async function signPicture(
  webp: Buffer,
  username: string,
): Promise<{ ok: true; signed: Buffer } | { ok: false; reason: string }> {
  try {
    const meta = await sharp(webp).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (width < 80 || height < 60) return { ok: false, reason: 'picture too small to sign' };

    const layout = signatureLayout(width, height, username);
    // a signature wider than the picture would be cropped into nonsense
    if (layout.w > width * 0.9) return { ok: false, reason: 'signature wider than the picture' };

    const signed = await sharp(webp)
      .composite([{ input: await draw(layout, username), left: layout.x, top: layout.y }])
      .webp({ quality: 82, effort: 4 })
      .toBuffer();
    return { ok: true, signed };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'unknown' };
  }
}
