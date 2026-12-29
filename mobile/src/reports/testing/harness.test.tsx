// @vitest-environment jsdom
/* What the harness does before a test's own hand touches the page. */
import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { renderWithProviders } from './harness';

vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('expo-secure-store', () => import('./stubs'));

it('keeps what is typed into a field while something else still waits to be drawn', () => {
  let drawAgain = (): void => undefined;
  function Page(): React.JSX.Element {
    const [words, setWords] = useState('old');
    const [, setTimes] = useState(0);
    drawAgain = () => setTimes((n) => n + 1);
    return <input aria-label="words" value={words} onChange={(e) => setWords(e.target.value)} />;
  }
  renderWithProviders(<Page />);
  const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  drawAgain();
  said.mockRestore();
  fireEvent.change(screen.getByLabelText('words'), { target: { value: 'new' } });
  expect(screen.getByLabelText<HTMLInputElement>('words').value).toBe('new');
});
