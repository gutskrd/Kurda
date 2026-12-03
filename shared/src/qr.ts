/**
 * QR codes as plain module grids, so a drawing can lay them out as paths in its own coordinates. Medium error
 * correction: a printed certificate still scans with a fold, a smudge or the seal's ribbon a little over its edge.
 */
import qrcode from 'qrcode-generator';

/** The dark and light modules of `text`'s QR code, row by row, without the quiet zone round it. */
export function qrModules(text: string): boolean[][] {
  if (text.length === 0) throw new RangeError('qr: nothing to encode');
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const count = qr.getModuleCount();
  return Array.from({ length: count }, (_, row) => Array.from({ length: count }, (_, col) => qr.isDark(row, col)));
}
