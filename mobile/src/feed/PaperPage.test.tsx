// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitWords } from '@kurda/shared';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, render, screen } from '@testing-library/react';
import { SetWords } from './PaperPage';

/** Lays the words out as tall as `lines` lines of whatever size they are set in. */
const tallAs = (lines: number): void => {
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get() {
      return lines * parseFloat(screen.getByText(text).style.lineHeight);
    },
  });
};

const text = 'Îro li ber çem. Hewa pir xweş bû.';
const fit = fitWords({ text, width: 120, height: 100, most: 22, least: 12 });
const sizeOf = (): number => parseFloat(screen.getByText(text).style.fontSize);

afterEach(() => {
  cleanup();
  delete (HTMLElement.prototype as { offsetHeight?: number }).offsetHeight;
});

describe('words on their page of paper', () => {
  it('keep the size they were reckoned at where that fits', () => {
    tallAs(1);
    render(<SetWords text={text} fit={fit} ink="#FFFFFF" room={100} />);
    expect(sizeOf()).toBe(fit.textSize);
  });

  it('step down where the letters turn out wider than reckoned, so no line is cut through', () => {
    tallAs(fit.textLines + 2);
    render(<SetWords text={text} fit={fit} ink="#FFFFFF" room={100} />);
    expect(sizeOf()).toBeLessThan(fit.textSize);
    expect(sizeOf()).toBeGreaterThan(fit.textSize * 0.7);
  });
});
