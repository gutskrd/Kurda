/**
 * QR codes as plain module grids, so a drawing can lay them out as paths in its own coordinates. Medium error
 * correction unless asked: a printed certificate still scans with a fold, a smudge or the seal's ribbon a little over
 * its edge. A code with a mark laid over its middle asks for high, which still reads with that part covered.
 */
import qrcode from 'qrcode-generator';

/** How much of a code may be lost and still read: about 7, 15, 25 and 30 per cent. */
export type QrLevel = 'L' | 'M' | 'Q' | 'H';

/** What a QR code's alphanumeric mode holds, in 5½ bits a character rather than 8. */
const ALPHANUMERIC = /^[0-9A-Z $%*+\-./:]+$/;

/** The dark and light modules of `text`'s QR code, row by row, without the quiet zone round it. */
export function qrModules(text: string, level: QrLevel = 'M'): boolean[][] {
  if (text.length === 0) throw new RangeError('qr: nothing to encode');
  const qr = qrcode(0, level);
  // Text in capitals goes in the denser mode, so the same words make a smaller, sparser code.
  qr.addData(text, ALPHANUMERIC.test(text) ? 'Alphanumeric' : 'Byte');
  qr.make();
  const count = qr.getModuleCount();
  return Array.from({ length: count }, (_, row) => Array.from({ length: count }, (_, col) => qr.isDark(row, col)));
}
