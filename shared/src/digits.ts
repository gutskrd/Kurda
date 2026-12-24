/** Figures between the scripts: written in a language's own digits, and read back from whichever keyboard typed them. */
import { numberFormat } from './locale-text.js';

/** Arabic and Persian digits as Western ones, as an Arabic, a Soranî or a Persian keyboard types them. */
export function westernDigits(typed: string): string {
  return typed.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));
}

/** A number or a time as Persian text writes it: 1404 is ۱۴۰۴. The server uses it where a runtime's own formatting does not reach. */
export function persianDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => String.fromCharCode(0x06f0 + Number(d)));
}

const PLUS_BEFORE_FIGURE = /(^|[^0-9A-Za-z\u200E\u2068])\+(?=[0-9۰-۹])/g;

/**
 * Keeps a plus in front of its number in Arabic and Persian text. Their figures run left to right, so a bare plus in a
 * right-to-left line lands behind the number; the mark before it is the one `Intl` writes. Soranî's own digits need none.
 */
export function plusFirst(locale: string): (text: string) => string {
  if (locale !== 'ar' && locale !== 'fa') return (text) => text;
  return (text) => text.replace(PLUS_BEFORE_FIGURE, '$1\u200E+');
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
  const signed = plusFirst(locale);
  if (own[0] === '0') return (figure) => signed(String(figure));
  return (figure) => signed(String(figure).replace(/[0-9%]/g, (c) => (c === '%' ? '٪' : own[Number(c)]!)));
}
