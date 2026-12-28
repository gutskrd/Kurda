// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { DEFAULT_PAPER, type LetterDecor, type PaperStroke } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { drag } from '../testing/finger';
import { laidOut } from '../testing/layout';
import { drawnSheets, useDrawnAgain } from './DrawnSheet';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const line = (y: number): PaperStroke => ({ tool: 'pen', color: 'navy', width: 6, points: Array.from({ length: 30 }, (_, i) => [100 + i * 20, y]).flat() });
const DECOR: LetterDecor = { paper: DEFAULT_PAPER, strokes: [line(300), line(500), line(700)], notes: [] };
const of = (over: Partial<Parameters<typeof drawnSheets>[0]> = {}) => drawnSheets({ decor: DECOR, title: null, words: ['Mala dapîra min'], photos: 0, ...over });

function Page({ sheets }: { sheets: ReturnType<typeof of> }): React.JSX.Element {
  const { watch, watching } = useDrawnAgain(sheets);
  return (
    <>
      {watch ? <button onClick={watch}>watch</button> : null}
      {watching}
    </>
  );
}

describe('a drawing watched as it was made', () => {
  it('is there for a drawing alone, not where a photo is among its pictures', () => {
    expect(of()).toEqual([{ title: null, words: 'Mala dapîra min', decor: expect.objectContaining({ strokes: DECOR.strokes }) }]);
    renderWithProviders(<Page sheets={of({ photos: 1 })} />);
    expect(screen.queryByText('watch')).toBeNull();
  });

  it('shows the lines there were by any moment along the bar, and all of them at its end', async () => {
    renderWithProviders(<Page sheets={of()} />);
    fireEvent.click(screen.getByText('watch'));
    expect(await screen.findByText('Drawn line by line in Hevalo. It is not a photo.')).toBeTruthy();
    expect(screen.getByText('Mala dapîra min')).toBeTruthy();
    laidOut(screen.getByTestId('drawn-page'), { width: 300 });
    const time = screen.getByTestId('drawn-time');
    laidOut(time.firstElementChild!, { width: 200 });
    const lines = (): number => screen.getByTestId('letter-paper-strokes').querySelectorAll('path').length;
    expect(lines()).toBe(3);
    await drag(time, [60, 0], { from: [60, 20] });
    await waitFor(() => expect(lines()).toBe(2));
    // The click a browser sends after a drag.
    fireEvent.click(time);
    fireEvent.click(screen.getByRole('button', { name: 'Watch it being drawn' }));
    await waitFor(() => expect(lines()).toBe(3));
  });
});
