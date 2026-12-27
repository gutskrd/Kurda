import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { localeDir } from '@kurda/shared';
import { STORE_SUBSCRIPTIONS_URL } from '../iap/reminders.js';
import { EMAIL_PICTURES } from './layout.js';
import { EMAIL_LOCALES, EMAIL_TEMPLATES, renderEmail, emailLocaleFor } from './templates.js';

/** A Persian email writes its numbers in Persian digits; read back as 0-9, one check fits every language. */
const latinDigits = (text: string): string => text.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

describe('renderEmail', () => {
  it('interpolates vars in the chosen locale', () => {
    const en = renderEmail('verify-email', 'en', { link: 'https://k/verify?t=1' });
    expect(en.subject).toBe('Confirm your email');
    expect(en.text).toContain('https://k/verify?t=1');

    const ku = renderEmail('password-reset', 'ku', { link: 'https://k/reset' });
    expect(ku.subject).toBe('Şîfreya xwe ji nû ve saz bike');
    expect(ku.text).toContain('https://k/reset');
  });

  /** The delete link a parent gets for a child's profile opens a page that asks first, and works for a week (family/notices.ts). */
  it('says the child profile’s delete link asks before it deletes and lasts 7 days, in every language', async () => {
    const { CHILD_LINK_DAYS } = await import('../family/notices.js');
    expect(CHILD_LINK_DAYS.remove).toBe(7);
    for (const locale of EMAIL_LOCALES) {
      const r = renderEmail('family-child-added', locale, { username: 'dilan', child: 'Rojîn', link: 'https://k/family/child', time: 't', privacy: 'p' });
      expect(latinDigits(r.text), locale).toMatch(/\b7\b/);
      expect(latinDigits(r.text), locale).not.toMatch(/\b90\b/);
    }
    expect(renderEmail('family-child-added', 'en').text).toMatch(/only once you confirm/);
    expect(renderEmail('family-child-added', 'ku').text).toMatch(/piştrast bikî/);
  });

  /* A statement of reasons names the redress outside Hevalo besides the review (DSA Art. 17(3)(f)). */
  it('tells a suspended or closed account it can also go to a court or a certified out-of-court body, in every language', () => {
    const court: Record<string, RegExp> = {
      en: /court.*certified out-of-court dispute settlement body/,
      de: /Gericht.*außergerichtlichen Streitbeilegungsstelle/,
      nl: /rechter.*buitengerechtelijke geschillenbeslechting/,
      fr: /tribunal.*règlement extrajudiciaire des litiges/,
      es: /tribunal.*resolución extrajudicial de litigios/,
      tr: /mahkemeye.*mahkeme dışı uyuşmazlık/,
      ar: /المحكمة.*تسوية النزاعات خارج المحاكم/,
      ku: /dadgehê.*derveyî dadgehê/,
      ckb: /دادگا.*دەرەوەی دادگا/,
    };
    for (const locale of EMAIL_LOCALES) {
      for (const template of ['account-suspended', 'account-closed'] as const) {
        const r = renderEmail(template, locale, { username: 'rojda', until: 'u', statement: 's', rule: 'r', content: 'c', review: 'v', link: 'https://k/standing' });
        expect(r.text, `${locale} ${template}`).toMatch(court[locale]!);
        expect(r.html, `${locale} ${template}`).toMatch(court[locale]!);
      }
    }
  });

  /** A Hevalo+ reminder says the day and the way to the store, and never a price, which only the store knows (iap/reminders.ts). */
  it('tells a member the day their free week ends or their plan renews and where to cancel, without a price, in every language', () => {
    const link = STORE_SUBSCRIPTIONS_URL.apple;
    for (const locale of EMAIL_LOCALES) {
      for (const template of ['plus-trial-ends', 'plus-renews', 'plus-renews-half', 'plus-anniversary'] as const) {
        const r = renderEmail(template, locale, { username: 'rojda', date: '16.12.2026', link });
        const where = `${template} ${locale}`;
        expect(r.subject, where).toContain('16.12.2026');
        expect(r.text, where).toContain('16.12.2026');
        expect(r.text, where).toContain('Hevalo+');
        expect(r.html, where).toContain(`href="${link}" class="btn"`);
        // no figure but the date it is given, so no price
        const copy = renderEmail(template, locale);
        expect(`${copy.subject}\n${copy.text}`, where).not.toMatch(/[\p{Nd}€$£]|EUR/u);
      }
    }
    expect(renderEmail('plus-trial-ends', 'en').text).toMatch(/cancel in your phone’s app store before then.*\n\nEvery lesson stays free either way\./s);
    expect(renderEmail('plus-renews', 'en').text).toMatch(/nothing to do\..*open your phone’s app store before then.*Thank you for keeping Hevalo going\./s);
    expect(renderEmail('plus-renews-half', 'en').text).toContain('with the payment for the six months ahead');
    expect(renderEmail('plus-anniversary', 'en').text).toMatch(/^Hello \{username\},\n\nA once-a-year note.*renews every month, next on \{date\}/s);
  });

  it('leaves unknown placeholders intact', () => {
    expect(renderEmail('deletion-notice', 'en', {}).text).toContain('{graceDays}');
  });

  /** The deletion notice is written for the variables the sender passes (name and days left), in both languages. */
  it('fills the deletion notice from what the sender passes', () => {
    for (const locale of EMAIL_LOCALES) {
      const r = renderEmail('deletion-notice', locale, { username: 'dilan', graceDays: '14' });
      expect(latinDigits(r.text), locale).toContain('14');
      expect(r.text, locale).toContain('dilan');
      expect(r.text, locale).not.toMatch(/\{[a-zA-Z]+\}/);
    }
  });

  // account and security mail is calm: no jokes, no emoji, and the action is to sign in
  it('keeps every account email free of emoji and of log in', () => {
    for (const template of EMAIL_TEMPLATES) {
      for (const locale of EMAIL_LOCALES) {
        const r = renderEmail(template, locale);
        const all = `${r.subject}\n${r.text}\n${r.html ?? ''}`;
        expect(all, `${template}/${locale}`).not.toMatch(/\p{Extended_Pictographic}/u);
        expect(all, `${template}/${locale}`).not.toMatch(/log ?in\b/i);
      }
    }
  });

  it('says how long each emailed link or code works', () => {
    expect(renderEmail('verify-email', 'en').text).toContain('24 hours');
    expect(renderEmail('verify-email-code', 'en').text).toContain('15 minutes');
    expect(renderEmail('password-reset', 'en').text).toContain('one hour');
    expect(renderEmail('oauth-no-password', 'en').text).toContain('one hour');
  });

  it('every template has a subject + text in every locale', () => {
    for (const template of EMAIL_TEMPLATES) {
      for (const locale of EMAIL_LOCALES) {
        const r = renderEmail(template, locale);
        expect(r.subject.length, `${template}/${locale}`).toBeGreaterThan(0);
        expect(r.text.length, `${template}/${locale}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('branded auth emails', () => {
  it('renders the verification code in both the HTML and the text fallback', () => {
    const r = renderEmail('verify-email-code', 'en', { code: '952530' });
    expect(r.subject).toBe('Your Hevalo verification code');
    expect(r.text).toContain('Welcome to Hevalo!');
    expect(r.text).toContain('952530');
    expect(r.text).toContain('This code is valid for 15 minutes.');
    expect(r.text).toMatch(/\n\nThe Hevalo team$/);
    expect(r.text).not.toContain('Thank you for choosing Hevalo.');
    expect(r.html).toContain('952530');
    expect(r.html).toContain('This code is valid for 15 minutes.');
    expect(r.html).not.toMatch(/\{[a-z]+\}/); // nothing left uninterpolated
  });

  it('renders the same code email in Kurmancî', () => {
    const r = renderEmail('verify-email-code', 'ku', { code: '952530' });
    expect(r.subject).toBe('Koda piştrastkirinê ya Hevalo');
    expect(r.text).toContain('Bi xêr hatî Hevalo!');
    expect(r.text).toContain('952530');
    expect(r.text).toContain('Ev kod ji bo 15 xulekan derbasdar e.');
    expect(r.text).toMatch(/\n\nTîma Hevalo$/);
    expect(r.html).toContain('Ev kod ji bo 15 xulekan derbasdar e.');
  });

  it('renders the reset button linking to the token URL, and the raw link in text', () => {
    const link = 'https://hevalo.app/reset-password?token=abc123';
    for (const [locale, button] of [
      ['en', 'Update password'],
      ['ku', 'Şîfreyê nû bike'],
    ] as const) {
      const r = renderEmail('password-reset', locale, { link });
      expect(r.html, locale).toContain(`href="${link}"`);
      expect(r.html, locale).toContain(button);
      // a client that refuses HTML still gets a usable link
      expect(r.text, locale).toContain(link);
      expect(r.text, locale).not.toContain('<a ');
    }
  });

  /** Each language gets its own copy, so English readers never get Kurmancî sign-up or recovery mail. */
  it('sends each language its own copy', () => {
    for (const tpl of ['verify-email-code', 'password-reset'] as const) {
      const en = renderEmail(tpl, 'en', { code: '1', link: 'x' });
      const ku = renderEmail(tpl, 'ku', { code: '1', link: 'x' });
      expect(en, `${tpl} still sends the same text to both`).not.toEqual(ku);
      // Letters Kurmancî needs and English does not catch Kurdish text in the English copy.
      expect(en.subject + en.text + (en.html ?? ''), `${tpl} en`).not.toMatch(/[îûêşçÎÛÊŞÇ]/);
      expect(ku.subject + ku.text, `${tpl} ku`).toMatch(/[îûêşç]/);
    }
  });

  it('gives every reader the language their app is in, and English to anyone else', () => {
    for (const locale of ['en', 'ku', 'ckb', 'de', 'nl', 'fr', 'es', 'sv', 'tr', 'ar', 'fa']) expect(emailLocaleFor(locale), locale).toBe(locale);
    // a browser's tag, as a copyright notice may carry, is read by its language
    expect(emailLocaleFor('de-AT')).toBe('de');
    expect(emailLocaleFor('ar-IQ')).toBe('ar');
    for (const other of ['it', 'ur', 'xx-YY', '', null, undefined]) expect(emailLocaleFor(other), `${other} should get English`).toBe('en');
  });

  it('escapes interpolated values in HTML but not in text', () => {
    const r = renderEmail('verify-email-code', 'en', { code: '<script>alert(1)</script>' });
    expect(r.html).not.toContain('<script>');
    expect(r.html).toContain('&lt;script&gt;');
    expect(r.text).toContain('<script>'); // plain text needs no escaping
  });
});

describe('the urgent-report email to moderators', () => {
  it('carries a link and nothing from the report', () => {
    for (const locale of EMAIL_LOCALES) {
      const r = renderEmail('moderation-urgent', locale, { link: 'https://admin.example/#/moderation/abc' });
      expect(r.text, locale).toContain('https://admin.example/#/moderation/abc');
      expect(r.text, locale).not.toMatch(/\{[a-z]+\}/);
    }
    expect(renderEmail('moderation-urgent', 'en').subject).toBe('A new urgent report needs review');
  });
});

describe('the email to a parent whose teen asked to stop supervision', () => {
  it('says when it ends, that nothing changes until then, and where to let them go sooner', () => {
    const vars = { username: 'rojda', teen: '@dilan', endsOn: '1 December 2026', time: '2026-11-24 08:14 UTC' };
    const en = renderEmail('parental-leave-requested', 'en', vars);
    expect(en.subject).toBe('@dilan asked to stop supervision');
    expect(en.text).toContain('It ends on 1 December 2026, unless you let them go sooner.');
    expect(en.text).toContain('Until then, everything stays as you set it.');
    expect(en.text).toContain('Settings, then Parental controls, then @dilan');
    const ku = renderEmail('parental-leave-requested', 'ku', { ...vars, endsOn: '1.12.2026' });
    expect(ku.text).toContain('1.12.2026');
    for (const term of ['Çavdêriya dêûbavan', 'ciwan', 'dêûbav']) expect(ku.text, term).toContain(term);
    for (const r of [en, ku]) expect(r.text).not.toMatch(/\{[a-zA-Z]+\}/);
  });
});

/** The emails that weigh on the reader, which come without a picture. */
const PLAIN: ReadonlySet<(typeof EMAIL_TEMPLATES)[number]> = new Set([
  'moderation-urgent', 'security-alert', 'account-suspended', 'account-closed', 'parental-ended',
  'copyright-received', 'copyright-removed', 'copyright-upheld', 'copyright-kept', 'copyright-counter-notice',
]);

/** Every email is designed from its own text: the same words, one picture at most, and one link or code to act on. */
describe('every email, designed', () => {
  const VARS = {
    username: 'rojda',
    link: 'https://hevalo.app/verify?token=abc123',
    code: '482915',
    previous: 'rojda_amed',
    time: '12 November 2026, 08:14 UTC',
    holdDays: '60',
    graceDays: '30',
    reference: 'CR-2026-0042',
    contact: 'contact@zagrosian.com',
    headline: 'An old session key was used again',
    list: '• one thing\n• another thing',
    name: 'A. Example',
    address: '1 Example Street',
    phone: '+31 6 00000000',
    email: 'person@example.org',
    statement: 'I made it myself.\nIt was removed by mistake.',
    signature: 'A. Example',
    restoreDate: '26 November 2026',
    until: '14 December 2026, 18:00 UTC',
    rule: 'Bullying or harassment',
    content: 'Your posts, comments, pictures and profile are hidden from everyone until the suspension ends.',
    review: 'This came from a report by another member, and a person reviewed it.',
    teen: '@dilan',
    parent: '@berfin',
    endsOn: '1 December 2026',
    child: 'Rojîn',
    privacy: 'https://hevalo.app/privacy#children',
    date: '16 December 2026',
  };
  /** The words of an HTML email, as a reader gets them. */
  const words = (html: string): string =>
    html
      .replace(/<style[\s\S]*?<\/style>/g, ' ')
      .replace(/<br>/g, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ');

  it('has a designed version in every language, with its picture, its heading and nothing left unfilled', () => {
    for (const template of EMAIL_TEMPLATES) {
      for (const locale of EMAIL_LOCALES) {
        const r = renderEmail(template, locale, VARS);
        const where = `${template} ${locale}`;
        expect(r.html, where).toMatch(new RegExp(`^<!doctype html><html lang="${locale}" dir="${localeDir(locale)}">`));
        // its picture moving, and at rest for a reader who wants less motion
        if (!PLAIN.has(template)) {
          expect(r.html, where).toMatch(
            /<img class="loop" src="https:\/\/hevalo\.app\/email\/([a-z-]+)\.gif" width="480" height="347" alt=""[^>]*><img class="still" src="https:\/\/hevalo\.app\/email\/\1\.jpg" width="480" height="347" alt="" style="display:none;/,
          );
        }
        expect(r.html, where).toContain('<h1 ');
        expect(r.html, where).not.toMatch(/\{[a-zA-Z]+\}/);
        // the page asks nothing of the reader's program but to draw it
        expect(r.html, where).not.toMatch(/<script|<link|<form|<iframe|\son[a-z]+=|javascript:/i);
      }
    }
  });

  it('says in the designed version everything the text says', () => {
    // the marks that keep a filled-in value's direction are compared apart, below
    const unmarked = (text: string): string => text.replace(/[\u2066-\u2069]/g, '');
    for (const template of EMAIL_TEMPLATES) {
      for (const locale of EMAIL_LOCALES) {
        const r = renderEmail(template, locale, VARS);
        // the link is the button and the line under it, or a link inside its sentence: compared without it
        const shown = unmarked(words(r.html)).replaceAll(VARS.link, '').replace(/\s+/g, ' ');
        for (const paragraph of unmarked(r.text).split(/\n{2,}/)) {
          const said = paragraph.replace(VARS.link, '').replace(/\s+/g, ' ').trim();
          if (said) expect(shown, `${template} ${locale}: ${said.slice(0, 50)}`).toContain(said);
        }
      }
    }
  });

  it('signs every email with a name alone on the last line, drawn in the footer', () => {
    for (const template of EMAIL_TEMPLATES) {
      for (const locale of EMAIL_LOCALES) {
        const r = renderEmail(template, locale, VARS);
        const signature = r.text.split(/\n{2,}/).at(-1)!;
        expect(signature, `${template} ${locale}`).toMatch(/^[^—–\-\n.!?:]*Hevalo[^\n.!?:]*$/);
        expect(r.html, `${template} ${locale}`).toMatch(new RegExp(`class="ink"[^>]*>${signature.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</p>`));
      }
    }
  });

  it('makes the link the one button, worded for what it does, with the address again underneath', () => {
    for (const [template, en, ku] of [
      ['verify-email', 'Confirm your email', 'E-nameya xwe piştrast bike'],
      ['password-reset', 'Update password', 'Şîfreyê nû bike'],
      ['oauth-no-password', 'Set a password', 'Şîfreyekê saz bike'],
      ['moderation-urgent', 'Open the report', 'Raporê veke'],
      ['security-alert', 'Open the security log', 'Têbîniyên ewlehiyê veke'],
    ] as const) {
      for (const [locale, label] of [['en', en], ['ku', ku]] as const) {
        const r = renderEmail(template, locale, VARS);
        const buttons = r.html.match(/<a href="[^"]*" class="btn"[^>]*>[^<]*<\/a>/g) ?? [];
        expect(buttons, `${template} ${locale}`).toHaveLength(1);
        expect(buttons[0], `${template} ${locale}`).toContain(`href="${VARS.link}"`);
        expect(buttons[0], `${template} ${locale}`).toContain(`>${label}</a>`);
        expect(words(r.html), `${template} ${locale}`).toContain(VARS.link);
      }
    }
  });

  it('shows the code large, and no button beside it', () => {
    const r = renderEmail('verify-email-code', 'en', VARS);
    expect(r.html).toMatch(/letter-spacing:8px[^>]*>482915</);
    expect(r.html).not.toContain('class="btn"');
  });

  it('never makes a link of an address somebody else wrote into an email', () => {
    // a copyright notice names the page it is about: only a page on Hevalo itself is linked
    const own = renderEmail('copyright-received', 'en', { ...VARS, link: 'https://hevalo.app/app/post/8842' });
    expect(own.html).toContain('<a href="https://hevalo.app/app/post/8842"');
    const elsewhere = renderEmail('copyright-received', 'en', { ...VARS, link: 'https://evil.example/app/post/8842' });
    expect(elsewhere.html).not.toContain('href="https://evil.example');
    expect(words(elsewhere.html)).toContain('https://evil.example/app/post/8842');
    // and what a person wrote in a statement is words, with its line breaks, whatever it looks like
    const notice = renderEmail('copyright-counter-notice', 'en', { ...VARS, statement: 'See https://evil.example/x\n<a href="https://evil.example">here</a>' });
    expect(notice.html).not.toContain('href="https://evil.example');
    expect(notice.html).toContain('See https://evil.example/x<br>&lt;a href=&quot;https://evil.example&quot;&gt;here&lt;/a&gt;');
  });

  it('draws no button for a link that is not a web address', () => {
    for (const link of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'not a link']) {
      const r = renderEmail('password-reset', 'en', { ...VARS, link });
      expect(r.html, link).not.toContain('class="btn"');
      expect(r.html, link).not.toMatch(/href="(javascript|data):/i);
    }
  });

  it('sets a short email in the middle and a long one from the edge', () => {
    expect(renderEmail('verify-email-code', 'en', VARS).html).toMatch(/<td align="center" style="padding:0 0 14px;"><p class="ink"/);
    expect(renderEmail('copyright-counter-notice', 'en', VARS).html).toMatch(/<td align="left" style="padding:0 0 14px;"><p class="ink"/);
  });

  it('has a loop and a still in the website’s public folder for every picture an email shows', () => {
    const folder = fileURLToPath(new URL('../../../web/public/email/', import.meta.url));
    for (const picture of Object.keys(EMAIL_PICTURES)) {
      for (const [kind, most] of [['gif', 300], ['jpg', 80]] as const) {
        const file = `${folder}${picture}.${kind}`;
        expect(existsSync(file), `${picture}.${kind}: run node scripts/generate-window-pictures.mjs`).toBe(true);
        expect(statSync(file).size, `${picture}.${kind} opens at once on a slow phone`).toBeLessThan(most * 1024);
      }
    }
  });

  it('gives each email the picture of what it is about', () => {
    const shown = (template: (typeof EMAIL_TEMPLATES)[number]) => /\/email\/([a-z-]+)\.gif/.exec(renderEmail(template, 'en', VARS).html)?.[1];
    expect(shown('verify-email')).toBe('pigeon-letter');
    expect(shown('verify-email-code')).toBe('pigeon-letter');
    expect(shown('password-reset')).toBe('pigeon-key');
    expect(shown('password-changed')).toBe('shutters');
    expect(shown('new-sign-in')).toBe('village');
    expect(shown('sign-in-attempts')).toBe('shutters');
    expect(shown('deletion-notice')).toBe('tea');
    expect(shown('family-child-added')).toBe('hen');
    expect(shown('plus-trial-ends')).toBe('tea');
  });

  it('opens a decision or a notice of law with no picture, which would play it down', () => {
    for (const template of PLAIN) {
      const { html } = renderEmail(template, 'en', VARS);
      expect(html.match(/<img /g), template).toHaveLength(1);
      expect(html, template).toContain('src="https://hevalo.app/logo.png"');
    }
  });
});

/** Every language's copy is its own, says what English says with the same filled-in parts, and runs the way it is read. */
describe('every email in every language', () => {
  const VARS = {
    username: 'rojda',
    link: 'https://hevalo.app/reset-password?token=abc123',
    code: '482915',
    time: '2026-11-12 08:14 UTC',
    reference: 'CR-2026-0042',
    teen: '@dilan',
  };
  const placeholders = (text: string): string[] => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))].sort();
  const count = (html: string, mark: string): number => html.split(mark).length - 1;

  it('has every template in every language, written for it rather than left in English', () => {
    for (const template of EMAIL_TEMPLATES) {
      const en = renderEmail(template, 'en');
      for (const locale of EMAIL_LOCALES.filter((l) => l !== 'en')) {
        const r = renderEmail(template, locale);
        expect(r.subject, `${template} ${locale}`).not.toBe(en.subject);
        expect(r.text, `${template} ${locale}`).not.toBe(en.text);
      }
    }
  });

  it('fills the same placeholders in every language as in English', () => {
    for (const template of EMAIL_TEMPLATES) {
      const en = renderEmail(template, 'en');
      for (const locale of EMAIL_LOCALES) {
        const r = renderEmail(template, locale);
        expect(placeholders(r.subject), `${template} ${locale} subject`).toEqual(placeholders(en.subject));
        expect(placeholders(r.text), `${template} ${locale} text`).toEqual(placeholders(en.text));
      }
    }
  });

  it('draws the button, the code and the panels where English has them, in every language', () => {
    for (const template of EMAIL_TEMPLATES) {
      const en = renderEmail(template, 'en', VARS).html;
      for (const locale of EMAIL_LOCALES) {
        const html = renderEmail(template, locale, VARS).html;
        for (const mark of ['class="btn"', 'letter-spacing:8px', 'class="panel ink"']) {
          expect(count(html, mark), `${template} ${locale}: ${mark}`).toBe(count(en, mark));
        }
      }
    }
  });

  it('shows beside the subject the first line after the greeting, however each language greets', () => {
    for (const locale of EMAIL_LOCALES) {
      const html = renderEmail('password-reset', locale, VARS).html;
      const preheader = /<div style="display:none;[^"]*">([^<]*)<\/div>/.exec(html)?.[1] ?? '';
      expect(preheader, locale).not.toBe('');
      expect(preheader, locale).not.toContain(VARS.username);
    }
  });

  it('runs Arabic, Persian and Soranî from the right and every other language from the left', () => {
    for (const template of EMAIL_TEMPLATES) {
      for (const locale of EMAIL_LOCALES) {
        const html = renderEmail(template, locale, VARS).html;
        const rtl = localeDir(locale) === 'rtl';
        expect(html, `${template} ${locale}`).toContain(`<table role="presentation" class="bg" lang="${locale}" dir="${rtl ? 'rtl' : 'ltr'}"`);
        if (rtl) expect(html, `${template} ${locale}`).not.toMatch(/align="left"|text-align:left/);
      }
    }
  });

  it('opens every line of an Arabic, Persian or Soranî text with a word of its own script, so plain text reads from the right', () => {
    for (const template of EMAIL_TEMPLATES) {
      for (const locale of ['ar', 'ckb', 'fa'] as const) {
        const r = renderEmail(template, locale);
        for (const line of [r.subject, ...r.text.split('\n')]) {
          // a value alone on its line takes its own direction; elsewhere the first letter decides
          const letter = /\p{L}/u.exec(line.replace(/\{\w+\}/g, ''))?.[0];
          if (letter !== undefined) expect(letter, `${template} ${locale}: ${line}`).toMatch(/\p{Script=Arabic}/u);
        }
      }
    }
  });

  it('keeps a filled-in name, address or time in its own direction inside Arabic, Persian and Soranî', () => {
    for (const locale of ['ar', 'ckb', 'fa'] as const) {
      const signIn = renderEmail('new-sign-in', locale, VARS);
      expect(signIn.text, locale).toContain(`(⁨${VARS.time}⁩)`);
      expect(signIn.text, locale).toContain(`⁨${VARS.username}⁩`);
      expect(signIn.html, locale).toContain(`⁨${VARS.time}⁩`);
      expect(renderEmail('parental-leave-requested', locale, VARS).subject, locale).toContain(`⁨${VARS.teen}⁩`);
      // alone on its line, the address sets that line's direction and is left as it is
      expect(renderEmail('password-reset', locale, VARS).text.split('\n'), locale).toContain(VARS.link);
    }
    // left-to-right languages are sent exactly as written
    for (const locale of EMAIL_LOCALES.filter((l) => localeDir(l) === 'ltr')) {
      expect(renderEmail('new-sign-in', locale, VARS).text, locale).not.toMatch(/[⁦-⁩]/);
    }
  });

  it('counts the days Arabic emails name with the singular noun, which is right from 11 to 99', async () => {
    const { USERNAME_HOLD_DAYS } = await import('@kurda/shared');
    const { DELETION_GRACE_DAYS } = await import('../gdpr/service.js');
    for (const days of [USERNAME_HOLD_DAYS, DELETION_GRACE_DAYS]) {
      expect(days).toBeGreaterThanOrEqual(11);
      expect(days).toBeLessThanOrEqual(99);
    }
    expect(renderEmail('deletion-notice', 'ar').text).toContain('{graceDays} يومًا');
  });
});
