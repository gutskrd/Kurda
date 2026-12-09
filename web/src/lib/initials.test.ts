import { describe, expect, it } from 'vitest';
import { firstInitial } from './initials';

describe('a player’s initial', () => {
  it('is the first letter, capitalised', () => {
    expect(firstInitial('rojda')).toBe('R');
    expect(firstInitial('  şêrko ')).toBe('Ş');
  });

  it('keeps an emoji at the start whole', () => {
    expect(firstInitial('🦊 Rojda')).toBe('🦊');
    expect(firstInitial('😀')).toBe('😀');
  });

  it('is empty for a name not yet typed', () => {
    expect(firstInitial('')).toBe('');
    expect(firstInitial('   ')).toBe('');
  });
});
