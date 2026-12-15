/**
 * A certificate as a PDF to keep or print: the sheet's drawing (shared art/certificate.ts) on an A4 page lying on its
 * side, which has the sheet's own proportions, with its words set where `CERTIFICATE_LINES` places them by the press
 * (pdf/press.ts), so names and lines in Arabic script are shaped and ordered right; the drawing is the same in every language.
 */
import {
  CERTIFICATE_INK,
  CERTIFICATE_LINES,
  CERTIFICATE_SHEET,
  LESSON_LANGS,
  certificateCheckUrl,
  certificateSvg,
  certificateText,
  formatCertificateCode,
  lessonLangDir,
  type CertificateLine,
  type CertificateText,
  type LessonLang,
} from '@kurda/shared';
import { Press, type FontKey, type Type } from '../pdf/press.js';
import { svgToPdf } from '../pdf/svg-to-pdf.js';
import type { CertificateView } from './service.js';

/** A4 on its side, in points: the sheet's 1400 × 990 is the same shape. */
const PAGE = { w: 841.89, h: 595.28 } as const;
const SCALE = PAGE.w / CERTIFICATE_SHEET.width;

/** Each line's face: Fraunces for the title and the name, Literata for what is read. */
const FACE: Readonly<Record<CertificateLine['key'], FontKey>> = {
  title: 'display',
  subtitle: 'semi',
  presented: 'italic',
  name: 'displayItalic',
  body: 'body',
  stamp: 'semi',
  signer: 'semi',
  date: 'semi',
  code: 'semi',
  codeLabel: 'semi',
};

/** How far a line may shrink to fit its width: a long name a good deal, the rest a little. */
const LEAST: Partial<Record<CertificateLine['key'], number>> = { name: 0.45, body: 0.7 };

const isLessonLang = (v: string): v is LessonLang => (LESSON_LANGS as readonly string[]).includes(v);

/** The site's name as printed under the number: its host and the checking page, `hevalo.app/verify`. */
export function checkSite(origin: string): string {
  try {
    return `${new URL(origin).host}/verify`;
  } catch {
    return 'hevalo.app/verify';
  }
}

/** Every line of a certificate's words, from the register's record of it. */
export function certificateWordsFor(c: CertificateView, origin: string): CertificateText {
  return certificateText({
    locale: c.locale,
    name: c.name,
    tier: c.tier,
    chapters: c.chapters,
    lessons: c.lessons,
    issuedOn: c.earnedOn,
    code: formatCertificateCode(c.code),
    site: checkSite(origin),
  });
}

export async function renderCertificatePdf(c: CertificateView, origin: string): Promise<Buffer> {
  const text = certificateWordsFor(c, origin);
  const rtl = isLessonLang(c.locale) && lessonLangDir(c.locale) === 'rtl';
  const press = new Press({ title: `${text.title} · ${text.name}`, subject: text.code, size: PAGE, lang: c.locale, rtl });
  press.page(CERTIFICATE_INK.paper);
  svgToPdf(press.doc, certificateSvg({ code: c.code, tier: c.tier, checkUrl: certificateCheckUrl(origin, c.code) }), 0, 0, { width: PAGE.w, height: PAGE.h, preserveAspectRatio: 'xMidYMid meet' });
  for (const line of CERTIFICATE_LINES) {
    const said = line.caps ? text[line.key].toLocaleUpperCase(c.locale === 'tr' ? 'tr' : undefined) : text[line.key];
    if (!said) continue;
    const size = line.size * SCALE;
    const width = line.max * SCALE;
    const base: Type = { font: FACE[line.key], size, color: CERTIFICATE_INK[line.ink], lead: size, tracking: line.tracking * size };
    const type = press.fit(said, width, base, LEAST[line.key] ?? 0.85);
    const left = line.align === 'center' ? line.x * SCALE - width / 2 : line.align === 'end' ? line.x * SCALE - width : line.x * SCALE;
    press.line(said, left, line.y * SCALE - type.lead / 2, type, line.align === 'center' ? 'center' : line.align === 'end' ? 'right' : 'left', width);
  }
  return press.finish();
}
