/** A number or a time as Persian text writes it: 1404 is ۱۴۰۴. The server uses it where a runtime's own formatting does not reach. */
import { numberFormat } from './locale-text.js';

export function persianDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => String.fromCharCode(0x06f0 + Number(d)));
}

/**
 * Writes a finished figure in a language's own digits: a count, a clock ("4:09"), a share ("3/10", "40%"), a badge
 * ("99+"). The digits come from `Intl`, so a figure matches every number formatted beside it, and a language that
 * writes 0–9 gets the figure back as it was. Grouping and decimal marks belong to `Intl.NumberFormat`.
 */
export function figureDigits(locale: string): (figure: number | string) => string {
  let own: string[];
  try {
    const format = numberFormat(locale, { useGrouping: false });
    own = Array.from({ length: 10 }, (_, n) => format.format(n));
  } catch {
    return String;
  }
  if (own[0] === '0') return String;
  return (figure) => String(figure).replace(/[0-9%]/g, (c) => (c === '%' ? '٪' : own[Number(c)]!));
}
