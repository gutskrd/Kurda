// @vitest-environment jsdom
/*
 * Settings' page for "Hevalo's window": pictures and words somebody puts on it are left for the widget, and shown at once.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../i18n/catalogues/en';
import { renderWithProviders } from '../reports/testing/harness';

const phone = vi.hoisted(() => ({ own: { words: null as string | null, pictures: [] as string[] }, left: [] as unknown[], picked: null as string | null, keeps: true, said: [] as string[] }));
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: async () => (phone.picked ? { canceled: false, assets: [{ uri: phone.picked }] } : { canceled: true, assets: null }),
}));
vi.mock('./ownPictures', () => ({ keepOwnPicture: async (uri: string) => (phone.keeps ? uri : null), ownPictureUri: async (name: string) => `file:///${name}` }));
vi.mock('./storage', () => ({ readWindow: async () => ({ day: null, locale: null, own: phone.own }) }));
vi.mock('./windowDay', () => ({ leaveWindowOwn: async (own: unknown) => void phone.left.push(own) }));
vi.mock('../theme/notice', () => ({ showNotice: (text: string) => void phone.said.push(text) }));

const { WindowWidgetPage } = await import('./WindowWidgetPage');

beforeEach(() => Object.assign(phone, { own: { words: null, pictures: [] }, left: [], picked: null, keeps: true, said: [] }));
afterEach(cleanup);

const add = (): void => void fireEvent.click(screen.getByTestId('window-add-picture'));
const removes = (): HTMLElement[] => screen.queryAllByRole('button', { name: en['windowWidget.own.remove'] });

describe('the page of Hevalo’s window', () => {
  it('puts a picked picture on the window and takes it off again', async () => {
    renderWithProviders(<WindowWidgetPage />);
    phone.picked = 'cat.jpg';
    add();
    await waitFor(() => expect(phone.left).toEqual([{ words: null, pictures: ['cat.jpg'] }]));
    fireEvent.click(removes()[0]!);
    expect(phone.left.at(-1)).toEqual({ words: null, pictures: [] });
    expect(removes()).toHaveLength(0);
  });

  it('changes nothing when no picture is chosen, and says so when one could not be kept', async () => {
    renderWithProviders(<WindowWidgetPage />);
    add();
    phone.picked = 'cat.jpg';
    phone.keeps = false;
    add();
    await waitFor(() => expect(phone.said).toEqual([en['windowWidget.own.failed']]));
    expect(phone.left).toEqual([]);
  });

  it('takes five pictures and then offers no sixth', async () => {
    phone.own = { words: null, pictures: ['a', 'b', 'c', 'd', 'e'] };
    renderWithProviders(<WindowWidgetPage />);
    await waitFor(() => expect(removes()).toHaveLength(5));
    expect(screen.queryByTestId('window-add-picture')).toBeNull();
  });

  it('shows their words as they are typed and keeps them once the typing rests, or the page is left', async () => {
    phone.own = { words: 'Dayê', pictures: [] };
    const { unmount } = renderWithProviders(<WindowWidgetPage />);
    const field = await screen.findByDisplayValue('Dayê');
    fireEvent.change(field, { target: { value: 'For my grandmother ' } });
    expect(screen.getByTestId('window-preview').textContent).toContain('For my grandmother');
    expect(phone.left).toEqual([]);
    await waitFor(() => expect(phone.left).toEqual([{ words: 'For my grandmother', pictures: [] }]));
    fireEvent.change(field, { target: { value: '' } });
    unmount();
    expect(phone.left.at(-1)).toEqual({ words: null, pictures: [] });
  });
});
