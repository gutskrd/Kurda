// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Text } from 'react-native';
import { interpolate } from '../i18n/format';
import { TRANSLATIONS, type TranslationKey } from '../i18n/translations';
import { navigation } from '../play/testing/navigation';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { MakerFaces, madeBy, makersOf, useMakers, type Maker } from './Makers';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  navigation.navigate.mockReset();
});

const t = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.en[key], vars);
const person = (id: string, displayName: string | null = null): Maker => ({ id, username: id, displayName, avatarUrl: null });
const [rojda, zelal, baran] = [person('rojda', 'Rojda'), person('zelal', 'Zelal'), person('baran')];

describe('who made a post', () => {
  it('is its writer, both of two, or one and how many more', () => {
    expect(makersOf({ author: rojda })).toBeNull();
    expect(madeBy({ author: rojda, makers: [] }, t)).toBe('Rojda');
    expect(madeBy({ author: rojda, makers: [zelal] }, t)).toBe('Rojda and Zelal');
    expect(madeBy({ author: rojda, makers: [zelal, baran] }, t)).toBe('Rojda and 2 more');
  });

  it('names whoever can still be shown first', () => {
    const gone = { ...rojda, unavailable: true as const };
    expect(makersOf({ author: gone, makers: [zelal, baran] })?.map((p) => p.id)).toEqual(['zelal', 'baran', 'rojda']);
    expect(madeBy({ author: gone, makers: [zelal, baran] }, t)).toBe('Zelal and 2 more');
  });

  it('shows two of the faces, however many they are', () => {
    renderWithProviders(<MakerFaces people={[rojda, zelal, baran]} size={40} ground="#fff" />);
    expect(screen.getByTestId('maker-faces').children).toHaveLength(2);
  });
});

function Line({ makers }: { makers?: Maker[] }) {
  const made = useMakers({ author: rojda, makers });
  return (
    <>
      <Text onPress={made?.open}>{made ? 'together' : 'alone'}</Text>
      {made?.sheet}
    </>
  );
}

describe('everybody who made it', () => {
  it('is asked for only of a post made by several', () => {
    renderWithProviders(<Line />);
    expect(screen.getByText('alone')).toBeTruthy();
  });

  it('stands in a sheet, each opening their profile once it has gone, but for one who can’t be shown', async () => {
    renderWithProviders(<Line makers={[zelal, { ...baran, unavailable: true }]} />);
    fireEvent.click(screen.getByText('together'));
    const sheet = within(await screen.findByTestId('makers-sheet'));
    expect(sheet.getByText('Rojda')).toBeTruthy();
    expect(sheet.queryByText(/baran/)).toBeNull();
    fireEvent.click(sheet.getByText('Zelal'));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'zelal' }));
  });
});
