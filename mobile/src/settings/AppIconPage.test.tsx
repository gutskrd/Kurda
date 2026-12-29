// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
const phone = vi.hoisted(() => ({ worn: null as string | null, refuses: false, asked: [] as (string | null)[] }));
vi.mock('../../modules/hevalo-icon', () => ({
  appIcon: {
    currentAsync: async () => phone.worn,
    chooseAsync: async (name: string | null) => {
      phone.asked.push(name);
      if (phone.refuses) throw new Error('no');
      phone.worn = name;
    },
  },
}));
const said = vi.hoisted(() => vi.fn());
vi.mock('../theme/notice', () => ({ showNotice: said }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { AppIconPage } from './AppIconPage';

const chosen = (): string[] => screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.getAttribute('data-testid')!);
const open = async (): Promise<void> => {
  renderWithProviders(<AppIconPage />);
  await act(async () => {});
};

beforeEach(() => Object.assign(phone, { worn: null, refuses: false, asked: [] }));
afterEach(() => {
  cleanup();
  said.mockClear();
});

describe('the icon on the home screen', () => {
  it('offers the usual one and every face of the logo’s days, each by its name, the worn one chosen', async () => {
    phone.worn = 'newroz';
    await open();
    expect(screen.getAllByRole('radio')).toHaveLength(9);
    expect(chosen()).toEqual(['app-icon-newroz']);
    expect(screen.getByRole('radio', { name: 'Hevalo asleep' })).toBeTruthy();
  });

  it('puts on the one that is tapped, and the usual one again', async () => {
    await open();
    expect(chosen()).toEqual(['app-icon-usual']);
    fireEvent.click(screen.getByTestId('app-icon-xew'));
    expect(chosen()).toEqual(['app-icon-xew']);
    // Tapping the one already worn asks the phone nothing.
    fireEvent.click(screen.getByTestId('app-icon-xew'));
    fireEvent.click(screen.getByTestId('app-icon-usual'));
    await act(async () => {});
    expect(phone.asked).toEqual(['xew', null]);
  });

  it('goes back to the one worn when the phone will not change it, and says so', async () => {
    phone.refuses = true;
    await open();
    fireEvent.click(screen.getByTestId('app-icon-sev'));
    await waitFor(() => expect(chosen()).toEqual(['app-icon-usual']));
    expect(said).toHaveBeenCalledTimes(1);
  });
});
