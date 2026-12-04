import { describe, expect, it } from 'vitest';
import { clearOf } from './palette';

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
