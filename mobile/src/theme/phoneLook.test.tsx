// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
const kept = vi.hoisted(() => [] as string[]);
const stored = vi.hoisted(() => ({ value: null as string | null }));
vi.mock('react-native', () => import('react-native-web'));
vi.mock('./themeModeStore', async () => {
  const { normalizePreference } = await import('./appearance');
  return { createThemeModeStore: () => ({ get: async () => normalizePreference(stored.value), set: async (value: string) => void (stored.value = value) }) };
});
vi.mock('../../modules/hevalo-look', () => ({ phoneLook: { keep: (look: string) => void kept.push(look) } }));
import { act, cleanup, render } from '@testing-library/react';
import { ThemeProvider, useTheme } from './ThemeProvider';

afterEach(() => {
  cleanup();
  kept.length = 0;
  stored.value = null;
});

let choose: ReturnType<typeof useTheme>['setPreference'];
function Chooser(): null {
  choose = useTheme().setPreference;
  return null;
}

it('keeps the choice made before this was built, and each one after, for Android’s next start', async () => {
  stored.value = 'light';
  await act(async () => {
    render(
      <ThemeProvider>
        <Chooser />
      </ThemeProvider>,
    );
  });
  expect(kept).toEqual(['light']);
  await act(async () => choose('system'));
  expect(kept).toEqual(['light', 'system']);
});
