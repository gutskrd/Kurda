// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePageLetters } from './letters';

const phone = vi.hoisted(() => ({ fontScale: 1 as number | undefined }));
vi.mock('react-native', () => ({ useWindowDimensions: () => ({ width: 390, height: 844, fontScale: phone.fontScale }) }));

describe('the letters on one of Home’s pages', () => {
  const at = (fontScale: number | undefined): number => {
    phone.fontScale = fontScale;
    return renderHook(() => usePageLetters()).result.current;
  };

  it('grow with the reader’s own setting, up to what a page can hold', () => {
    expect(at(1.2)).toBe(1.2);
    expect(at(3.1)).toBe(1.35);
  });

  it('are never set smaller than they are drawn', () => {
    expect(at(0.8)).toBe(1);
    expect(at(undefined)).toBe(1);
  });
});
