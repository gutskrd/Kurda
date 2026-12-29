import { describe, expect, it } from 'vitest';
import { renderEmailHtml, safeHref, type EmailDesign } from './layout.js';
import { answerHtml } from './support-inbox.js';

/** The email layout as mail programs need it: inline styles, sized images, dark-mode colours, and filled-in text never read as markup. */

const design = (over: Partial<EmailDesign> = {}): EmailDesign => ({
  brand: 'hevalo',
  lang: 'en',
  title: 'A subject',
  blocks: [{ kind: 'text', parts: ['Hello.'] }],
  align: 'center',
  ...over,
});

describe('the email layout', () => {
  it('is one table-built page with its styles on the elements, and colours for the night', () => {
    const html = renderEmailHtml(design({ heading: 'A heading', picture: 'key', preheader: 'Shown beside the subject' }));
    expect(html).toMatch(/^<!doctype html><html lang="en" dir="ltr">/);
    expect(html).toContain('<meta name="color-scheme" content="light dark">');
    expect(html).toContain('@media (prefers-color-scheme:dark)');
    expect(html).toContain('<table role="presentation"');
    expect(html).toContain('<title>A subject</title>');
    // the line an inbox shows beside the subject is in the page and out of sight
    expect(html).toMatch(/<div style="display:none;[^"]*">Shown beside the subject<\/div>/);
    // every image says its size, so the page does not jump, and is decoration to a screen reader
    for (const img of html.match(/<img [^>]*>/g) ?? []) expect(img).toMatch(/width="\d+" height="\d+" alt="(Hevalo)?"/);
    // The picture moves; the still beside it is hidden unless reduced motion is asked for.
    expect(html).toContain('<img class="loop" src="https://hevalo.app/email/things/key.gif" width="200" height="200"');
    expect(html).toMatch(/<img class="still" src="https:\/\/hevalo\.app\/email\/things\/key\.png" width="200" height="200" alt="" style="display:none;mso-hide:all;/);
    expect(html).toContain('@media (prefers-reduced-motion:reduce){.loop{display:none!important}.still{display:block!important}}');
  });

  it('wears the sender’s own mark: Hevalo’s, or Zagrosian’s', () => {
    const hevalo = renderEmailHtml(design());
    expect(hevalo).toContain('<a href="https://hevalo.app"');
    expect(hevalo).toContain('src="https://hevalo.app/logo.png"');
    // and its name in its own lettering, still read where pictures are not shown, with a light one only for the night
    expect(hevalo).toContain('<img src="https://hevalo.app/email/hevalo.png" width="90" height="22" alt="Hevalo" class="day ink"');
    expect(hevalo).toMatch(/hevalo-night\.png" width="90" height="22" alt="" class="night ink" style="display:none;mso-hide:all;/);
    expect(hevalo).toContain('.day{display:none!important}.night{display:inline-block!important}');
    // Zagrosian's mark and name are one picture, its wordmark, never the name set in a typeface
    const zagrosian = renderEmailHtml(design({ brand: 'zagrosian' }));
    expect(zagrosian).toContain('<a href="https://zagrosian.com"');
    expect(zagrosian).toContain('<img src="https://hevalo.app/email/zagrosian.png" width="190" height="48" alt="Zagrosian"');
    expect(zagrosian).not.toMatch(/>Zagrosian<\/span>/);
    expect(zagrosian).not.toContain('hevalo.png');
    // who the sender is, in both: the registered name, address and number
    for (const html of [hevalo, zagrosian]) expect(html).toMatch(/Zagrosian, .+ · KvK \d+/);
  });

  it('never reads what was filled in as markup', () => {
    const nasty = '<img src=x onerror=alert(1)>"\'&';
    const html = renderEmailHtml(
      design({
        title: nasty,
        heading: nasty,
        preheader: nasty,
        signoff: nasty,
        blocks: [
          { kind: 'text', parts: [nasty, { link: nasty }, { mailto: nasty }] },
          { kind: 'code', code: nasty },
          { kind: 'details', lines: [nasty] },
          { kind: 'quote', caption: nasty, text: nasty },
          { kind: 'button', label: nasty, href: 'https://hevalo.app/x' },
        ],
      }),
    );
    expect(html).not.toContain('<img src=x');
    expect(html).not.toMatch(/onerror=alert\(1\)>/);
    // Each of the twelve places it was filled into shows it as text.
    expect(html.split('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;').length - 1).toBe(12);
  });

  it('opens only web addresses from a button, and links a sentence only to Hevalo’s own pages', () => {
    expect(safeHref('https://hevalo.app/reset?token=a&b=c')).toBe('https://hevalo.app/reset?token=a&b=c');
    for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', ' data:text/html,x', 'vbscript:x', 'mailto:a@b.c', 'hevalo.app/reset', '']) expect(safeHref(bad), bad).toBeNull();

    const button = renderEmailHtml(design({ blocks: [{ kind: 'button', label: 'Go', href: 'javascript:alert(1)' }] }));
    expect(button).not.toContain('class="btn"');
    expect(button).not.toContain('href="javascript:');

    const sentence = (link: string) => renderEmailHtml(design({ blocks: [{ kind: 'text', parts: ['About ', { link }] }] }));
    expect(sentence('https://hevalo.app/app/post/1')).toContain('<a href="https://hevalo.app/app/post/1"');
    for (const other of ['https://hevalo.app.evil.example/x', 'https://evil.example/hevalo.app', 'http://evilhevalo.app/x']) {
      expect(sentence(other), other).not.toMatch(/<a href="[^"]*evil/);
    }
    // an address to write to is a link only when it is an address
    const write = (mailto: string) => renderEmailHtml(design({ blocks: [{ kind: 'text', parts: [{ mailto }] }] }));
    expect(write('support@hevalo.app')).toContain('<a href="mailto:support@hevalo.app"');
    expect(write('support@hevalo.app?bcc=x@evil.example"')).not.toContain('<a href="mailto:support@hevalo.app?bcc');
  });

  it('runs a right-to-left email from the right, with addresses, the code, the mark and the sender still left to right', () => {
    const html = renderEmailHtml(
      design({
        lang: 'ar',
        dir: 'rtl',
        align: 'start',
        fallback: 'إن لم يعمل الزر، انسخ هذا الرابط:',
        help: { text: 'تحتاج إلى مساعدة؟ اكتب إلى {email}.', email: 'support@hevalo.app' },
        blocks: [
          { kind: 'text', parts: ['عن ', { link: 'https://hevalo.app/app/post/1' }] },
          { kind: 'code', code: '482915' },
          { kind: 'details', lines: ['الاسم: A. Example'] },
          { kind: 'quote', caption: 'كتبت:', text: 'مرحبًا' },
          { kind: 'button', label: 'افتح', href: 'https://hevalo.app/x' },
        ],
      }),
    );
    expect(html).toMatch(/^<!doctype html><html lang="ar" dir="rtl">/);
    // said again on the outer table, for programs that drop the page's own attributes
    expect(html).toContain('<table role="presentation" class="bg" lang="ar" dir="rtl"');
    // a long email is read from the right edge, its panels and quotes too
    expect(html).toContain('<td align="right" style="padding:0 0 14px;"><p class="ink"');
    expect(html).toMatch(/<td align="right" style="padding:2px 0 16px;"><div class="panel ink" style="[^"]*text-align:right;/);
    expect(html).toMatch(/<div class="rule" style="border-right:3px solid [^;]+;padding:2px 0;padding-right:14px;text-align:right;">/);
    expect(html).not.toMatch(/align="left"|text-align:left|border-left|padding-left:14px/);
    // what is not words in Arabic keeps its own direction
    expect(html).toContain('<a href="https://hevalo.app/app/post/1" dir="ltr"');
    expect(html).toContain('<a href="mailto:support@hevalo.app" dir="ltr"');
    expect(html).toContain('<a href="https://hevalo.app/x" dir="ltr" class="ink3"');
    expect(html).toMatch(/<div class="panel ink" dir="ltr"[^>]*>482915<\/div>/);
    expect(html).toContain('<a href="https://hevalo.app" dir="ltr"');
    expect(html).toMatch(/<p class="ink3" dir="ltr"[^>]*>Hevalo · Zagrosian, /);
  });

  it('runs left to right when no direction is given', () => {
    const html = renderEmailHtml(design({ align: 'start' }));
    expect(html).toContain('<table role="presentation" class="bg" lang="en" dir="ltr"');
    expect(html).toContain('<td align="left" style="padding:0 0 14px;">');
  });

  it('gives the button’s address again as words only when there is a button to fail', () => {
    const withButton = renderEmailHtml(design({ fallback: 'If the button doesn’t work, copy this link:', blocks: [{ kind: 'button', label: 'Go', href: 'https://hevalo.app/x?y=1' }] }));
    expect(withButton).toContain('If the button doesn’t work, copy this link:');
    expect(withButton).toContain('>https://hevalo.app/x?y=1</a>');
    expect(renderEmailHtml(design({ fallback: 'If the button doesn’t work, copy this link:' }))).not.toContain('copy this link');
  });
});

describe('an answer from the support inbox, designed', () => {
  const quoted = { caption: 'On Wed, 11 Nov 2026, Rojda <rojda@example.org> wrote:', text: 'My streak is gone.\n<b>Help</b>' };

  it('keeps the paragraphs and line breaks of what was written, and quotes the mail it answers', () => {
    const html = answerHtml({ brand: 'hevalo', subject: 'Re: My streak', body: 'Hello Rojda,\n\nIt is back.\nNothing else changed.\n\nRojhat', quoted });
    expect(html.match(/<p class="ink"/g)).toHaveLength(3);
    expect(html).toContain('It is back.<br>Nothing else changed.');
    expect(html).toContain('On Wed, 11 Nov 2026, Rojda &lt;rojda@example.org&gt; wrote:');
    expect(html).toContain('My streak is gone.<br>&lt;b&gt;Help&lt;/b&gt;');
    // a letter, not a notice: no picture and no heading
    expect(html).not.toContain('/email/things/');
    expect(html).not.toContain('<h1');
  });

  it('wears Zagrosian’s mark when it answers for the business', () => {
    expect(answerHtml({ brand: 'zagrosian', subject: 'Re: Hello', body: 'Thank you.' })).toContain('src="https://hevalo.app/email/zagrosian.png"');
  });

  it('quotes a very long mail only in part, so the answer stays the answer', () => {
    const html = answerHtml({ brand: 'hevalo', subject: 'Re: Long', body: 'Thank you.', quoted: { caption: 'They wrote:', text: 'x'.repeat(9000) } });
    expect(html).toContain(`${'x'.repeat(4000)}…`);
    expect(html).not.toContain('x'.repeat(4001));
  });
});
