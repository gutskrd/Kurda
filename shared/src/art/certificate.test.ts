import { describe, expect, it } from 'vitest';
import { qrModules } from '../qr.js';
import { CERTIFICATE_QR, CERTIFICATE_SCENE, CERTIFICATE_SEAL_ALONE, CERTIFICATE_SHEET, certificateSealSvg, certificateSvg } from './certificate.js';

const CODE = '7K3M9QXR2D5T8VW0';
const URL = `https://hevalo.app/c/${CODE}`;

/** Only what every place a certificate is drawn (browser, phone, PDF) draws the same. */
const ALLOWED = new Set(['svg', 'title', 'defs', 'g', 'path', 'circle', 'ellipse', 'rect', 'linearGradient', 'radialGradient', 'stop', 'clipPath']);

/** The rules every drawing keeps: allowed elements only, ids once each, every reference resolved, nothing from outside. */
function check(svg: string): void {
  const problems: string[] = [];
  for (const m of svg.matchAll(/<([A-Za-z][\w:-]*)/g)) if (!ALLOWED.has(m[1]!)) problems.push(`<${m[1]}>`);
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!);
  if (new Set(ids).size !== ids.length) problems.push('an id twice');
  for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) if (!ids.includes(m[1]!)) problems.push(`url(#${m[1]}) points at nothing`);
  if (/\bon\w+=|href=|NaN|Infinity|undefined/.test(svg)) problems.push('a handler, link or broken number');
  if (/https?:|<image|<script|<style|<foreignObject|<use|<text|data:|javascript:/i.test(svg.replace('xmlns="http://www.w3.org/2000/svg"', '')))
    problems.push('reaches outside the drawing');
  expect(problems).toEqual([]);
}

/** The QR code's own path, the one drawn square to the pixel. */
const qrPath = (svg: string): string | undefined => /<path d="([^"]*)"[^>]*shape-rendering="crispEdges"/.exec(svg)?.[1];

describe('certificateSvg', () => {
  it('draws a valid, self-contained sheet for every stamp, with and without its seal', () => {
    for (const tier of [1, 2, 3] as const) {
      check(certificateSvg({ code: CODE, tier, checkUrl: URL }));
      check(certificateSvg({ code: CODE, tier, seal: false }));
    }
  });

  it('draws the same sheet every time, and keeps the address only in its QR code', () => {
    const svg = certificateSvg({ code: CODE, tier: 3, checkUrl: URL });
    expect(certificateSvg({ code: CODE, tier: 3, checkUrl: URL })).toBe(svg);
    expect(svg).not.toContain('hevalo.app');
    expect(svg).not.toContain(CODE);
  });

  it('works its lace from the number, so no two certificates share it', () => {
    const lace = (code: string) => certificateSvg({ code, tier: 1, seal: false }).match(/<path d="[^"]*" fill="none" stroke="[^"]*" stroke-width="0\.9"\/>/)?.[0];
    expect(lace(CODE)).toBeDefined();
    expect(lace('0000000000000000')).not.toBe(lace(CODE));
  });

  it('signs every sheet in pen, on its own line, with or without the seal', () => {
    for (const seal of [true, false]) {
      const svg = certificateSvg({ code: CODE, tier: 1, seal });
      const pen = [...svg.matchAll(/<path d="([^"]+)" fill="none" stroke="#1f2d4a"[^>]*stroke-linecap="round"/g)];
      expect(pen).toHaveLength(1);
      // the traced line is a few strokes of smooth curves, not a filled shape
      expect(pen[0]![1]).toMatch(/^(M[\d. -]+(C[\d. -]+)+)+$/);
    }
  });

  it('presses a different seal for each stamp', () => {
    const sheets = [1, 2, 3].map((tier) => certificateSvg({ code: CODE, tier: tier as 1 | 2 | 3 }));
    expect(new Set(sheets).size).toBe(3);
  });

  it('leaves the QR frame empty until it is issued, then fills it with the address’s code inside the frame', () => {
    expect(qrPath(certificateSvg({ code: CODE, tier: 1 }))).toBeUndefined();
    const d = qrPath(certificateSvg({ code: CODE, tier: 1, checkUrl: URL }))!;
    expect(d).toBeTruthy();
    const dark = qrModules(URL)
      .flat()
      .filter(Boolean).length;
    // each run of dark modules is one square-cornered subpath; together they cover every dark module
    const m = CERTIFICATE_QR.size / qrModules(URL).length;
    const covered = [...d.matchAll(/h(-?[\d.]+)v/g)].reduce((sum, r) => sum + Math.round(Number(r[1]) / m), 0);
    expect(covered).toBe(dark);
    const xs = [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map((r) => [Number(r[1]), Number(r[2])] as const);
    const [x0, y0] = [CERTIFICATE_QR.cx - CERTIFICATE_QR.size / 2, CERTIFICATE_QR.cy - CERTIFICATE_QR.size / 2];
    for (const [x, y] of xs) {
      expect(x).toBeGreaterThanOrEqual(x0 - 0.01);
      expect(y).toBeGreaterThanOrEqual(y0 - 0.01);
      expect(x).toBeLessThan(x0 + CERTIFICATE_QR.size);
      expect(y).toBeLessThan(y0 + CERTIFICATE_QR.size);
    }
  });

  it('keeps the sheet’s shape at any width, labels itself when asked and hides itself otherwise', () => {
    const svg = certificateSvg({ code: CODE, tier: 2, width: 700, title: 'Bawername <Rojda & Şêrîn>' });
    expect(svg).toMatch(new RegExp(`width="700" height="${(700 * CERTIFICATE_SHEET.height) / CERTIFICATE_SHEET.width}"`));
    expect(svg).toContain('role="img"');
    expect(svg).toContain('Bawername &lt;Rojda &amp; Şêrîn&gt;');
    check(svg);
    expect(certificateSvg({ code: CODE, tier: 2 })).toContain('aria-hidden="true"');
  });

  it('leans Hevalo in from the band on the left, unless the page lays the moving scene there', () => {
    const still = certificateSvg({ code: CODE, tier: 3, idPrefix: 'cert' });
    const bare = certificateSvg({ code: CODE, tier: 3, idPrefix: 'cert', scene: false });
    check(bare);
    // the scene is kept inside the band, which crops him as the screen's edge does on the road
    expect(still).toContain('id="certscrop"');
    expect(still).toContain(`matrix(${CERTIFICATE_SCENE.scale} 0 0 ${CERTIFICATE_SCENE.scale} ${CERTIFICATE_SCENE.x} ${CERTIFICATE_SCENE.y})`);
    expect(bare).not.toContain('certs');
    expect(bare.length).toBeLessThan(still.length);
  });

  it('refuses a width it cannot draw at', () => {
    for (const width of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => certificateSvg({ code: CODE, tier: 1, width })).toThrow(RangeError);
  });
});

describe('certificateSealSvg', () => {
  it('draws the seal alone, valid, square and the same each time, one for each stamp', () => {
    const seals = ([1, 2, 3] as const).map((tier) => certificateSealSvg({ tier, size: 160 }));
    for (const svg of seals) {
      check(svg);
      expect(svg).toContain('width="160" height="160"');
      expect(svg).toContain(`viewBox="0 0 ${CERTIFICATE_SEAL_ALONE.box} ${CERTIFICATE_SEAL_ALONE.box}"`);
    }
    expect(new Set(seals).size).toBe(3);
    expect(certificateSealSvg({ tier: 3, size: 160 })).toBe(seals[2]);
    expect(() => certificateSealSvg({ tier: 1, size: 0 })).toThrow(RangeError);
  });

  it('uses ids of its own, so the seal and the sheet can share a page', () => {
    const ids = (svg: string) => new Set([...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    const sheet = ids(certificateSvg({ code: CODE, tier: 3, checkUrl: URL }));
    for (const id of ids(certificateSealSvg({ tier: 3 }))) expect(sheet.has(id), id).toBe(false);
  });
});
