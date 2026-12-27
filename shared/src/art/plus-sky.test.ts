import { describe, expect, it } from 'vitest';
import { PAGE } from '../themes.js';
import { CLOUD_BANK, PLUS_SKY, cloudBankSvg, type CloudBank } from './plus-sky.js';

const BANKS: readonly CloudBank[] = ['far', 'mid', 'near'];
const SCHEMES = ['light', 'dark'] as const;

const light = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const first = (svg: string): string => /(?:fill|stop-color)="(#[0-9a-fA-F]{6})"/.exec(svg)![1]!;

describe('the clouds the Hevalo+ page opens in', () => {
  it('ends the nearest bank in the page’s own colour, so the cloud becomes the page', () => {
    for (const scheme of SCHEMES) expect(cloudBankSvg('near', scheme).toLowerCase(), scheme).toContain(PAGE[scheme].page.toLowerCase());
  });

  it('draws each nearer bank brighter than the one behind it, and all of them brighter than the sky they stand against', () => {
    for (const scheme of SCHEMES) {
      const tones = [PLUS_SKY[scheme][1], ...BANKS.map((bank) => first(cloudBankSvg(bank, scheme)))].map(light);
      expect(tones, scheme).toEqual([...tones].sort((a, b) => a - b));
    }
  });

  it('keeps every bank small and wide enough to drift behind the widest phone', () => {
    expect(CLOUD_BANK.width).toBeGreaterThan(480 + 2 * 40);
    for (const scheme of SCHEMES) for (const bank of BANKS) expect(cloudBankSvg(bank, scheme).length, `${scheme} ${bank}`).toBeLessThan(1500);
  });
});
