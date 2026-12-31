// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ fontScale: 1 }));
vi.mock('react-native', async () => ({
  ...(await import('../play/testing/native')),
  useWindowDimensions: () => ({ width: 375, height: 667, scale: 2, fontScale: phone.fontScale }),
}));
vi.mock('react-native-svg', async () => ({ ...(await import('../reports/testing/svg')), SvgXml: () => null }));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { renderWithProviders } from '../reports/testing/harness';
import { laidOut } from '../testing/layout';
import { phoneProps } from '../testing/phoneProps';
import { lineWidth } from '../theme/wordWidth';
import { spacing } from '../theme/tokens';
import { Foreheads, type TableSeat } from './WhoAmIStage';

afterEach(() => {
  phone.fontScale = 1;
  localStorage.clear();
  cleanup();
});

const seat = (n: number, over: Partial<TableSeat> = {}): TableSeat => ({
  seat: n, name: `Seat ${n}`, mine: false, card: null, kind: null, points: 0, asked: 0, solved: false, out: false, left: false, onTurn: false, answer: null, ...over,
});

describe('the table round Who Am I', () => {
  it('keeps the meaning on a card whole, by the width the table really has', () => {
    phone.fontScale = 2;
    const card = { word: 'tû', meanings: { en: 'mulberry' } } as unknown as TableSeat['card'];
    renderWithProviders(<Foreheads dialect="kmr" label="Table" seats={[seat(0, { mine: true }), seat(1), seat(2, { card })]} />);
    const tableWidth = 300;
    laidOut(screen.getByLabelText('Table'), { width: tableWidth });
    const grown = phoneProps(screen.getByText('mulberry'), 'maxFontSizeMultiplier').maxFontSizeMultiplier as number;
    const inside = tableWidth * 0.47 - spacing.xs * 2 - spacing.sm * 2;
    expect(lineWidth('mulberry', grown)).toBeLessThanOrEqual(inside);
    expect(lineWidth('mulberry', grown)).toBeGreaterThan(inside * 0.9);
  });
});
