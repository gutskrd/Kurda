import { describe, expect, it } from 'vitest';
import { FIRST_PAINTS } from '../../games/colouring/rules.js';
import { COLOURING_PICTURES, PAINT_IDS } from './pictures.js';
import { BLUSH, SHEET } from './draw.js';

const parted = (layers: (typeof COLOURING_PICTURES)[number]['layers']): string[] => layers.flatMap((l) => ('part' in l ? [l.part] : []));
const each = COLOURING_PICTURES.map((p) => [p.id, p] as const);

describe('the colouring game’s pictures', () => {
  it('has pictures for every level, each named in both kinds of Kurdish', () => {
    expect(new Set(COLOURING_PICTURES.map((p) => p.id)).size).toBe(COLOURING_PICTURES.length);
    for (const level of ['beginner', 'intermediate', 'advanced']) expect(COLOURING_PICTURES.filter((p) => p.level === level).length).toBeGreaterThanOrEqual(6);
    for (const { name } of COLOURING_PICTURES) {
      expect(name.kmr).toMatch(/^\p{Script=Latin}[\p{Script=Latin} ]*$/u);
      expect(name.ckb).toMatch(/^\p{Script=Arabic}[\p{Script=Arabic} ]*$/u);
    }
  });

  it.each(each)('%s: every part that is drawn is asked for or painted from the start', (_, p) => {
    const drawn = new Set(parted(p.layers));
    const known = [...p.parts.map((part) => part.id), ...Object.keys(p.given ?? {})];
    expect([...drawn].sort()).toEqual([...new Set(known)].sort());
    expect(new Set(known).size).toBe(known.length);
  });

  it.each(each)('%s: its marks stand on the sheet and apart from each other', (_, p) => {
    for (const { at } of p.parts) {
      expect(at[0]).toBeGreaterThan(16);
      expect(at[0]).toBeLessThan(SHEET.width - 16);
      expect(at[1]).toBeGreaterThan(16);
      expect(at[1]).toBeLessThan(SHEET.height - 6);
    }
    p.parts.forEach((a, i) => p.parts.slice(i + 1).forEach((b) => expect(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]), `${a.id} and ${b.id}`).toBeGreaterThan(20)));
  });

  it.each(each)('%s: every look names each part, in colours its level knows and more than one of them', (_, p) => {
    expect(p.looks.length).toBeGreaterThanOrEqual(3);
    expect(new Set(p.looks.map(String)).size).toBe(p.looks.length);
    const known: readonly string[] = p.level === 'beginner' ? FIRST_PAINTS : PAINT_IDS;
    for (const look of p.looks) {
      expect(look).toHaveLength(p.parts.length);
      for (const paint of look) expect(known).toContain(paint);
      expect(new Set(look).size).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(each)('%s: nothing a face stands on is asked for in black', (_, p) => {
    const faced = new Set<string>();
    p.layers.forEach((layer, i) => {
      if (!('fill' in layer) || layer.fill !== BLUSH) return;
      const under = parted(p.layers.slice(0, i)).at(-1);
      if (under) faced.add(under);
    });
    const black = p.looks.flatMap((look) => p.parts.filter((_part, i) => look[i] === 'black').map((part) => part.id));
    expect(black.filter((id) => faced.has(id) && id !== 'stripes')).toEqual([]);
  });

  it('pours the tea red, as it is drunk', () => {
    const tea = COLOURING_PICTURES.find((p) => p.id === 'tea')!;
    const at = tea.parts.findIndex((part) => part.id === 'tea');
    expect(new Set(tea.looks.map((look) => look[at]))).toEqual(new Set(['red']));
  });

  it('brings every colour of the course somewhere', () => {
    const met = new Set(COLOURING_PICTURES.flatMap((p) => p.looks.flat()));
    expect([...PAINT_IDS].filter((id) => !met.has(id))).toEqual([]);
  });
});
