import { ACCENT, PAGE, PROVIDER } from '@kurda/shared';

/**
 * How every email from Hevalo and Zagrosian looks: the sender's mark, for a friendly mail one moving picture, a large
 * heading, a few short lines, one thing to press or a code to type, and a footer saying who wrote and where to
 * answer. This file only draws; the words come from the plain text (templates.ts) or a support answer.
 *
 * Mail programs draw a small, old subset of HTML, so: tables with every style inline, since some drop stylesheets;
 * images at an address (no SVG), each sized so the page does not jump; and a still beside each moving picture for programs
 * honouring reduced motion.
 *
 * Filled-in text is always escaped. A button is drawn only for an http(s) address and an inline link only for one
 * on Hevalo itself; anything else stays text.
 *
 * Arabic and Soranî run right to left, said on the page and again on its outer table, since some programs drop the
 * page's own attributes; sides are named left and right, which every program reads. Addresses, the code, the mark and
 * the sender's details stay left to right inside them.
 */

export type EmailBrand = 'hevalo' | 'zagrosian';

/** Where the images an email points at are served from: the website's own public folder. */
export const EMAIL_ASSET_ORIGIN = 'https://hevalo.app';

/** A piece of a sentence: words, an address to link, or an email address to write to. */
export type Inline = string | { link: string } | { mailto: string };

/**
 * The things a mail may open with (scripts/generate-window-pictures.mjs paints them), each alone on the mail's own page: the
 * pigeon bringing a letter or a key, the rooster calling out that somebody has come, a glass of tea, a hen with her chicks.
 */
export const EMAIL_PICTURES = ['letter', 'key', 'rooster', 'tea', 'hen'] as const;
export type EmailPicture = (typeof EMAIL_PICTURES)[number];
/** The side of the square a thing is shown in. */
const PICTURE_SIDE = 200;

export type EmailBlock =
  /** a paragraph; `quiet` for the small print under the thing to press */
  | { kind: 'text'; parts: readonly Inline[]; quiet?: boolean }
  /** the one thing to press */
  | { kind: 'button'; label: string; href: string }
  /** a code to type in, large and spaced */
  | { kind: 'code'; code: string }
  /** lines kept as lines, in a panel: a list, a form's answers, somebody's statement */
  | { kind: 'details'; lines: readonly string[] }
  /** what somebody wrote, quoted under an answer to it */
  | { kind: 'quote'; caption: string; text: string };

export interface EmailDesign {
  brand: EmailBrand;
  /** the language it is written in, for `lang` */
  lang: string;
  /** which way that language runs; left to right when not said */
  dir?: 'ltr' | 'rtl';
  /** the subject, for the page's title */
  title: string;
  /** the line an inbox shows after the subject */
  preheader?: string;
  picture?: EmailPicture;
  heading?: string;
  blocks: readonly EmailBlock[];
  /** short emails are set in the middle; long ones are read from the edge */
  align: 'center' | 'start';
  /** who signs it: "The Hevalo team" */
  signoff?: string;
  /** "Need a hand? Write to {email}." with the address to write to */
  help?: { text: string; email: string };
  /** "If the button doesn’t work, copy this link:" for the address the button opens */
  fallback?: string;
}

/** Zagrosian's wordmark on its tile, as scripts/generate-window-pictures.mjs draws it: shown size, and capital height. */
export const ZAGROSIAN_EMAIL_WORDMARK = { file: 'zagrosian.png', width: 190, height: 48, cap: 16 } as const;

/**
 * Hevalo's name in its lettering, set beside its mark: green, and light for a mail program that asks for its night colours.
 * One that darkens the page by itself keeps the green, which is read on both.
 */
export const HEVALO_EMAIL_LETTERING = { day: 'hevalo.png', night: 'hevalo-night.png', width: 90, height: 22, colors: { day: ACCENT.light.fill, night: PAGE.dark.ink } } as const;

interface Brand {
  name: string;
  home: string;
  /** the mark on its own tile, with the name in its lettering beside it; or a wordmark, the mark and the name in one picture, set alone */
  mark: { tile: string } | { wordmark: string; width: number; height: number };
}

const SANS = "system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

const BRANDS: Readonly<Record<EmailBrand, Brand>> = {
  hevalo: { name: 'Hevalo', home: 'https://hevalo.app', mark: { tile: `${EMAIL_ASSET_ORIGIN}/logo.png` } },
  zagrosian: {
    name: 'Zagrosian',
    home: 'https://zagrosian.com',
    mark: { wordmark: `${EMAIL_ASSET_ORIGIN}/email/${ZAGROSIAN_EMAIL_WORDMARK.file}`, width: ZAGROSIAN_EMAIL_WORDMARK.width, height: ZAGROSIAN_EMAIL_WORDMARK.height },
  },
};

/** Day colours; the stylesheet below gives the night ones to programs that ask. */
const INK = PAGE.light.ink;
const INK_3 = PAGE.light.inkSoft;
const PAPER = '#ffffff';
const PANEL = PAGE.light.surface;
const RULE = PAGE.light.raised;
const NIGHT = PAGE.dark;

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** An address a button may open: http or https only, never `javascript:` or `data:`. */
export function safeHref(value: string): string | null {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** An address a sentence may link to: only one on Hevalo itself. */
function ownHref(value: string): string | null {
  const href = safeHref(value);
  if (!href) return null;
  const host = new URL(href).hostname;
  return host === 'hevalo.app' || host.endsWith('.hevalo.app') || host === 'zagrosian.com' || host.endsWith('.zagrosian.com') ? href : null;
}

const MAILBOX = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

/** Text somebody wrote, with its line breaks kept. */
function lines(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, '<br>');
}

function inline(parts: readonly Inline[]): string {
  return parts
    .map((part) => {
      // a line break somebody wrote is kept; nothing else in their words is markup
      if (typeof part === 'string') return lines(part);
      if ('link' in part) {
        const href = ownHref(part.link);
        return href
          ? `<a href="${escapeHtml(href)}" dir="ltr" class="ink" style="color:${INK};text-decoration:underline;word-break:break-all;">${escapeHtml(part.link)}</a>`
          : escapeHtml(part.link);
      }
      return MAILBOX.test(part.mailto)
        ? `<a href="mailto:${escapeHtml(part.mailto)}" dir="ltr" class="ink" style="color:${INK};text-decoration:underline;">${escapeHtml(part.mailto)}</a>`
        : escapeHtml(part.mailto);
    })
    .join('');
}

type Side = 'left' | 'right';

const row = (inner: string, align: string, pad: string): string => `<tr><td align="${align}" style="padding:${pad};">${inner}</td></tr>`;

/** `start` is the side a line begins on: left, or right in a right-to-left email. */
function block(b: EmailBlock, align: 'center' | Side, start: Side): string {
  switch (b.kind) {
    case 'text':
      return row(
        b.quiet
          ? `<p class="ink3" style="margin:0;font:400 14px/1.55 ${SANS};color:${INK_3};">${inline(b.parts)}</p>`
          : `<p class="ink" style="margin:0;font:400 16px/1.55 ${SANS};color:${INK};">${inline(b.parts)}</p>`,
        align,
        b.quiet ? '0 0 10px' : '0 0 14px',
      );
    case 'button': {
      const href = safeHref(b.href);
      // An address a button may not open is shown as text, so nothing is lost and nothing can be pressed.
      if (!href) return row(`<p class="ink" style="margin:0;font:400 15px/1.5 ${SANS};color:${INK};word-break:break-all;">${escapeHtml(b.href)}</p>`, align, '0 0 14px');
      return row(
        `<a href="${escapeHtml(href)}" class="btn" style="display:inline-block;background:${ACCENT.light.fill};border-bottom:4px solid ${ACCENT.light.lip};color:${ACCENT.light.ink};font:700 17px/1.2 ${SANS};text-decoration:none;padding:15px 34px 13px;border-radius:16px;">${escapeHtml(b.label)}</a>`,
        'center',
        '10px 0 24px',
      );
    }
    case 'code':
      return row(
        `<div class="panel ink" dir="ltr" style="display:inline-block;background:${PANEL};color:${INK};font:700 34px/1 'SF Mono',ui-monospace,Menlo,Consolas,monospace;letter-spacing:8px;padding:20px 22px 20px 30px;border-radius:18px;">${escapeHtml(b.code)}</div>`,
        'center',
        '8px 0 22px',
      );
    case 'details':
      return row(
        `<div class="panel ink" style="background:${PANEL};color:${INK};font:400 15px/1.6 ${SANS};padding:16px 18px;border-radius:14px;text-align:${start};">${b.lines.map(lines).join('<br>')}</div>`,
        start,
        '2px 0 16px',
      );
    case 'quote':
      return row(
        `<div class="rule" style="border-${start}:3px solid ${RULE};padding:2px 0;padding-${start}:14px;text-align:${start};">` +
          `<p class="ink3" style="margin:0 0 6px;font:400 13px/1.5 ${SANS};color:${INK_3};">${escapeHtml(b.caption)}</p>` +
          `<p class="ink3" style="margin:0;font:400 14px/1.55 ${SANS};color:${INK_3};">${lines(b.text)}</p></div>`,
        start,
        '10px 0 16px',
      );
  }
}

/** Hevalo's name for the day or the night; with pictures off its `alt` stands there as a name in plain type. */
function lettering(when: 'day' | 'night', alt: string): string {
  const { width, height, [when]: file } = HEVALO_EMAIL_LETTERING;
  const hidden = when === 'night' ? 'display:none;mso-hide:all;' : 'display:inline-block;';
  return `<img src="${EMAIL_ASSET_ORIGIN}/email/${file}" width="${width}" height="${height}" alt="${alt}" class="${when} ink" style="${hidden}vertical-align:middle;border:0;padding-left:10px;font:700 20px/1 ${SANS};color:${INK};">`;
}

/** The whole email as HTML. */
export function renderEmailHtml(design: EmailDesign): string {
  const brand = BRANDS[design.brand];
  const dir = design.dir ?? 'ltr';
  const start: Side = dir === 'rtl' ? 'right' : 'left';
  const align = design.align === 'center' ? 'center' : start;
  const rows: string[] = [];

  // the sender's mark and name, which read the same way in every language
  const mark =
    'wordmark' in brand.mark
      ? `<img src="${brand.mark.wordmark}" width="${brand.mark.width}" height="${brand.mark.height}" alt="${brand.name}" style="display:inline-block;vertical-align:middle;border:0;">`
      : `<img src="${brand.mark.tile}" width="34" height="34" alt="" style="display:inline-block;vertical-align:middle;border:0;border-radius:10px;">` +
        lettering('day', brand.name) +
        lettering('night', '');
  rows.push(row(`<a href="${brand.home}" dir="ltr" style="text-decoration:none;">${mark}</a>`, 'center', '0 0 22px'));
  if (design.picture) {
    const side = `width="${PICTURE_SIDE}" height="${PICTURE_SIDE}" alt=""`;
    const at = `${EMAIL_ASSET_ORIGIN}/email/things/${design.picture}`;
    rows.push(
      row(
        `<img class="loop" src="${at}.gif" ${side} style="display:block;border:0;">` +
          `<img class="still" src="${at}.png" ${side} style="display:none;mso-hide:all;border:0;">`,
        'center',
        '0 0 18px',
      ),
    );
  }
  if (design.heading) {
    rows.push(row(`<h1 class="h1 ink" style="margin:0;font:700 28px/1.22 ${SANS};letter-spacing:-0.02em;color:${INK};">${escapeHtml(design.heading)}</h1>`, design.picture ? 'center' : align, '0 0 14px'));
  }
  for (const b of design.blocks) rows.push(block(b, align, start));

  // under a line: who signs it, where to write, and who the sender is
  const foot: string[] = [];
  if (design.signoff) foot.push(`<p class="ink" style="margin:0 0 10px;font:600 14px/1.5 ${SANS};color:${INK};">${escapeHtml(design.signoff)}</p>`);
  if (design.fallback) {
    const button = design.blocks.find((b): b is Extract<EmailBlock, { kind: 'button' }> => b.kind === 'button');
    const href = button ? safeHref(button.href) : null;
    if (href) {
      foot.push(
        `<p class="ink3" style="margin:0 0 10px;font:400 13px/1.5 ${SANS};color:${INK_3};word-break:break-all;">${escapeHtml(design.fallback)} <a href="${escapeHtml(href)}" dir="ltr" class="ink3" style="color:${INK_3};text-decoration:underline;">${escapeHtml(href)}</a></p>`,
      );
    }
  }
  if (design.help) {
    const [before, after = ''] = design.help.text.split('{email}');
    foot.push(`<p class="ink3" style="margin:0 0 10px;font:400 13px/1.5 ${SANS};color:${INK_3};">${inline([before ?? '', { mailto: design.help.email }, after])}</p>`);
  }
  foot.push(
    `<p class="ink3" dir="ltr" style="margin:0;font:400 12px/1.5 ${SANS};color:${INK_3};">${escapeHtml(
      design.brand === 'hevalo' ? `${PROVIDER.brand} · ${PROVIDER.legalName}, ${PROVIDER.address} · KvK ${PROVIDER.kvk}` : `${PROVIDER.legalName}, ${PROVIDER.address} · KvK ${PROVIDER.kvk}`,
    )}</p>`,
  );
  rows.push(`<tr><td style="height:16px;font-size:0;line-height:0;">&nbsp;</td></tr><tr><td align="center" class="rule" style="padding:22px 0 0;border-top:1px solid ${RULE};">${foot.join('')}</td></tr>`);

  const lang = escapeHtml(design.lang);
  const preheader = design.preheader
    ? `<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px;">${escapeHtml(design.preheader)}</div>`
    : '';
  return (
    `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">` +
    `<title>${escapeHtml(design.title)}</title><style>` +
    `@media (prefers-color-scheme:dark){.day{display:none!important}.night{display:inline-block!important}.bg{background:${NIGHT.page}!important}.ink{color:${NIGHT.ink}!important}.ink3{color:${NIGHT.inkSoft}!important}` +
    `.btn{background:${ACCENT.dark.fill}!important;border-color:${ACCENT.dark.lip}!important;color:${ACCENT.dark.ink}!important}.panel{background:${NIGHT.surface}!important}.rule{border-color:${NIGHT.high}!important}}` +
    `@media (prefers-reduced-motion:reduce){.loop{display:none!important}.still{display:block!important}}` +
    `@media (max-width:480px){.h1{font-size:25px!important}.wrap{padding:28px 20px 32px!important}}` +
    `</style></head><body class="bg" style="margin:0;padding:0;background:${PAPER};-webkit-text-size-adjust:100%;">${preheader}` +
    `<table role="presentation" class="bg" lang="${lang}" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};"><tr><td class="wrap" align="center" style="padding:40px 24px 44px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">${rows.join('')}</table>` +
    `</td></tr></table></body></html>`
  );
}
