import { describe, expect, it } from 'vitest';
import { clearOf, seeThrough } from './palette';

describe('clearOf', () => {
  it('keeps a hex colour’s own hue at no strength', () => {
    expect(clearOf('#F6F1E7')).toBe('#F6F1E700');
    expect(clearOf('#f6f1e7cc')).toBe('#f6f1e700');
    expect(clearOf('#abc')).toBe('#aabbcc00');
  });

  it('keeps an rgb colour’s own hue at no strength', () => {
    expect(clearOf('rgba(23, 36, 43, 0.9)')).toBe('rgba(23, 36, 43, 0)');
    expect(clearOf('rgb(238 243 245)')).toBe('rgba(238, 243, 245, 0)');
  });

  it('falls back to clear for anything else', () => {
    expect(clearOf('white')).toBe('transparent');
  });
});

describe('seeThrough', () => {
  it('keeps the colour and shows only so much of it, however it is written', () => {
    expect(seeThrough('#32D46B', 0.3)).toBe('#32D46B4d');
    expect(seeThrough('#fff', 1)).toBe('#ffffffff');
    expect(seeThrough('rgba(23,36,43,0.9)', 0.3)).toBe('rgba(23, 36, 43, 0.3)');
    expect(seeThrough('transparent', 0.3)).toBe('transparent');
  });
});
