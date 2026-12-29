// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));

import { laidOut } from '../testing/layout';
import { renderWithProviders } from '../reports/testing/harness';
import { HeadButton } from './HeadButton';

afterEach(cleanup);

/** The button with so much room for it, and its word so wide. */
function shown(room: number, word: number): string | null {
  renderWithProviders(<HeadButton label="Publish" icon="send" onPress={vi.fn()} testID="go" />);
  laidOut(screen.getAllByText('Publish')[0]!, { width: word, height: 20 });
  laidOut(screen.getByTestId('go'), { width: room, height: 48 });
  return screen.getByTestId('go').textContent;
}

it('says its word where that fits, and shows a picture named by it where it does not', () => {
  expect(shown(140, 100)).toBe('Publish');
  cleanup();
  expect(shown(90, 100)).toBe('');
  expect(screen.getByRole('button', { name: 'Publish' })).toBeTruthy();
});
