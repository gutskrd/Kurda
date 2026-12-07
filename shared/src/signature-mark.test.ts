import { describe, expect, it } from 'vitest';
import { deerMarkPath } from './art/deer-mark.js';
import { handleEms, signatureLayout, signatureSvg } from './signature-mark.js';

describe('signatureLayout', () => {
  it('sits inside the bottom-right corner, not against it', () => {
    const at = signatureLayout(1000, 800, 'rojhat');
    expect(at.x + at.w).toBeLessThan(1000);
    expect(at.y + at.h).toBeLessThan(800);
    // an inset proportional to the picture, so it reads the same at any size
    expect(1000 - at.x - at.w).toBeGreaterThan(10);
  });

  it('never places it off the picture, however odd the shape', () => {
    const at = signatureLayout(100, 90, 'averylonghandle_with.more');
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.y).toBeGreaterThanOrEqual(0);
  });

  it('scales with the picture, within readable bounds', () => {
    const small = signatureLayout(300, 300, 'ada');
    const large = signatureLayout(3000, 3000, 'ada');
    expect(large.h).toBeGreaterThan(small.h);
    // a mark too small to read is decoration; one too large is graffiti
    expect(small.h).toBeGreaterThanOrEqual(22);
    expect(large.h).toBeLessThanOrEqual(56);
  });

  it('fits the pill to the handle', () => {
    expect(signatureLayout(900, 700, 'averylonghandle').w).toBeGreaterThan(signatureLayout(900, 700, 'ap').w);
    // narrow letters make a narrower pill than wide ones of the same count
    expect(signatureLayout(900, 700, 'iiiiii').w).toBeLessThan(signatureLayout(900, 700, 'mmmmmm').w);
  });

  it('keeps the deer and the handle inside the pill', () => {
    const at = signatureLayout(1200, 900, 'şêrîn.çû');
    expect(at.glyphX).toBeGreaterThan(0);
    expect(at.glyphY + at.glyph).toBeLessThanOrEqual(at.h);
    expect(at.textX).toBeGreaterThan(at.glyphX + at.glyph);
    expect(at.textX + handleEms('@şêrîn.çû') * at.font).toBeLessThan(at.w);
  });
});

describe('handleEms', () => {
  it('counts a character it has no width for as the widest, so the pill grows rather than clips', () => {
    expect(handleEms('Ж')).toBeGreaterThanOrEqual(handleEms('m'));
  });
});

describe('signatureSvg', () => {
  it('draws the whole deer, eyes included, at every size', () => {
    for (const side of [200, 3000]) {
      const svg = signatureSvg(signatureLayout(side, side, 'ada'), 'ada');
      expect(svg).toContain(`d="${deerMarkPath()}"`);
    }
  });

  it('cannot be broken out of by a hostile handle', () => {
    const svg = signatureSvg(signatureLayout(900, 700, 'x'), '"><script>x</script>');
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('@&quot;&gt;&lt;script&gt;');
  });
});
