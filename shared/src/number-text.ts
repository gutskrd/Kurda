/**
 * Numbers as each language writes them, for every screen of both apps. The app puts them together itself: an iPhone's
 * engine has no short counts and writes Soranî with Persian figures, some browsers know no Kurdish, and phones differ
 * from release to release. Only money is left to the platform's `Intl`, which knows every currency's sign and place.
 */

/** What stands between a language's figures, where its percent sign goes, and how it writes a number below zero. */
interface Marks {
  group: string;
  point: string;
  percent: string;
  /** Its nought, where it does not write 0–9; the other nine follow it. */
  nought?: string;
  minus?: string;
  /** The smallest whole number it splits into thousands, where that is not 1000: Spanish leaves four figures whole. */
  groupsFrom?: number;
}

const ARABIC_NOUGHT = '٠';
const EUROPEAN = { group: '.', point: ',', percent: '{n}\u00a0%' };

const MARKS: Readonly<Record<string, Marks>> = {
  en: { group: ',', point: '.', percent: '{n}%' },
  ku: { ...EUROPEAN, percent: '%{n}' },
  ckb: { group: '٬', point: '٫', percent: '{n}٪', nought: ARABIC_NOUGHT, minus: '\u200e\u2212' },
  nl: { ...EUROPEAN, percent: '{n}%' },
  de: EUROPEAN,
  es: { ...EUROPEAN, groupsFrom: 10_000 },
  fr: { ...EUROPEAN, group: '\u202f' },
  sv: { ...EUROPEAN, group: '\u00a0', minus: '\u2212' },
  tr: { ...EUROPEAN, percent: '%{n}' },
  ar: { group: ',', point: '.', percent: '{n}\u200e%\u200e', minus: '\u200e-' },
  fa: { group: '٬', point: '٫', percent: '{n}٪', nought: '۰', minus: '\u200e\u2212' },
};

const languageOf = (locale: string | undefined): string => locale?.split('-')[0] ?? '';

/** How a number is asked for. Anything beyond these is money or a measure, which `Intl` writes. */
export type NumberOptions = Intl.NumberFormatOptions;
/** Writes one number after another the same way. */
export interface NumberWriter {
  format: (value: number) => string;
}

/** Rounded to so many decimals as it reads (1.005 to 1.01), where the binary number behind it lies a hair lower. */
function rounded(size: number, decimals: number): string {
  if (decimals > 15) return String(size);
  const cut = Number(`${Math.round(Number(`${size}e${decimals}`))}e-${decimals}`);
  return Number.isNaN(cut) ? size.toFixed(decimals) : cut.toFixed(decimals);
}

function own(marks: Marks, options: NumberOptions): NumberWriter {
  const { minimumIntegerDigits = 1, minimumFractionDigits = 0, useGrouping = true } = options;
  const percent = options.style === 'percent';
  const most = options.maximumFractionDigits ?? Math.max(minimumFractionDigits, percent ? 0 : 3);
  const figures = (text: string): string =>
    marks.nought ? text.replace(/[0-9]/g, (d) => String.fromCharCode(marks.nought!.charCodeAt(0) + Number(d))) : text;
  return {
    format: (value) => {
      const [whole = '0', rest = ''] = rounded(Math.abs(value) * (percent ? 100 : 1), most).split('.');
      const grouped = useGrouping && Number(whole) >= (marks.groupsFrom ?? 1000) ? whole.replace(/\B(?=(\d{3})+$)/g, marks.group) : whole;
      const decimals = rest.replace(/0+$/, '').padEnd(minimumFractionDigits, '0');
      const said = figures(grouped.padStart(minimumIntegerDigits, '0') + (decimals && marks.point + decimals));
      // An amount that is cut to nothing has no sign.
      const minus = value < 0 && /[1-9]/.test(whole + decimals) ? (marks.minus ?? '-') : '';
      return minus + (percent ? marks.percent.replace('{n}', said) : said);
    },
  };
}

/** The tag money and measures are asked for with: Kurmancî places them as German does, Soranî as Arabic and Persian do. */
function platformTag(locale: string | undefined, style: NumberOptions['style']): string | undefined {
  const lang = languageOf(locale);
  if (lang === 'ku') return 'de';
  if (lang === 'ckb') return style === 'currency' ? 'ar-u-nu-arab' : 'fa-u-nu-arab';
  return locale;
}

/** What the platform wrote, in the language's own figures: a phone may give Soranî Persian ones, and Arabic either kind. */
export function inFigures(text: string, locale: string | undefined): string {
  const marks = MARKS[languageOf(locale)];
  if (!marks) return text;
  const own = (d: number): string => (marks.nought ? String.fromCharCode(marks.nought.charCodeAt(0) + d) : String(d));
  return text.replace(/[٠-٩۰-۹]/g, (d) => own(d.charCodeAt(0) & 0xf)).replace(/٬/g, marks.nought ? '٬' : marks.group).replace(/٫/g, marks.nought ? '٫' : marks.point);
}

const writers = new Map<string, NumberWriter>();

/** A writer for numbers in a language, kept, as a long list asks for the same one again. Throws where `Intl` would. */
export function numberFormat(locale: string | undefined, options: NumberOptions = {}): NumberWriter {
  const key = `${locale ?? ''} ${JSON.stringify(options)}`;
  let writer = writers.get(key);
  if (!writer) {
    const marks = MARKS[languageOf(locale)];
    const { style = 'decimal' } = options;
    if (marks && (style === 'decimal' || style === 'percent')) writer = own(marks, options);
    else {
      const platform = new Intl.NumberFormat(platformTag(locale, options.style), options);
      writer = { format: (value) => inFigures(platform.format(value), locale) };
    }
    writers.set(key, writer);
  }
  return writer;
}

/** A number as the language writes it: 1299 is 1,299, 1.299, ١٬٢٩٩ or ۱٬۲۹۹. */
export function numberText(value: number, locale: string | undefined, options?: NumberOptions): string {
  try {
    return numberFormat(locale, options).format(value);
  } catch {
    return String(value);
  }
}

/** A size in megabytes: "4.2 MB", "4,2 Mo". */
export function megabytesText(mb: number, locale: string): string {
  const unit = { fr: 'Mo', ar: 'م.ب' }[languageOf(locale)] ?? 'MB';
  return `${numberText(mb, locale, { maximumFractionDigits: 1 })}\u00a0${unit}`;
}
