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
import { useState } from 'react';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { KURDISH_SIGNS, type KurdishSign } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { watchNotices } from '../testing/notices';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { en } from '../i18n/catalogues/en';
import { FriendSign, OwnSignRow, SignChoice, useOwnSign } from './signs';
import { SIGN_WORDS } from './words';

patchReactNativeWeb({ reduceMotion: true });
const signedIn = testAuth.user;
afterEach(() => {
  cleanup();
  testAuth.user = signedIn;
});

function own(sign: KurdishSign | null | undefined, save: unknown = ok({ user: {} })) {
  testAuth.client = fakeClient({ 'PATCH /me': save } as never);
  const Page = () => {
    const [kept, setKept] = useState(sign);
    const [open, setOpen] = useState(false);
    const answer = useOwnSign(kept, setKept);
    if (!answer) return null;
    return open ? (
      <SignChoice
        shown={answer.shown}
        onChoose={(next) => {
          answer.choose(next);
          setOpen(false);
        }}
      />
    ) : (
      <OwnSignRow shown={answer.shown} onPress={() => setOpen(true)} />
    );
  };
  renderWithProviders(<Page />);
  return testAuth.client as ReturnType<typeof fakeClient>;
}
const sent = (client: ReturnType<typeof fakeClient>): unknown[] => client.calls.filter((c) => c.method === 'PATCH').map((c) => c.body);

describe('Kurdish and you, on your own profile', () => {
  it('asks quietly until it is answered, then one tap on a picture answers, closes and saves', async () => {
    const client = own(null);
    fireEvent.click(screen.getByRole('button', { name: en['kurdishYou.title'] }));
    const choices = within(await screen.findByRole('radiogroup')).getAllByRole('radio');
    expect(choices).toHaveLength(KURDISH_SIGNS.length);
    expect(choices.every((c) => c.getAttribute('aria-checked') === 'false')).toBe(true);
    expect(screen.queryByTestId('sign-off')).toBeNull();

    fireEvent.click(screen.getByTestId('sign-hear'));
    expect(await screen.findByRole('button', { name: `${en['kurdishYou.title']}, ${en['kurdishYou.hear']}` })).toBeTruthy();
    expect(sent(client)).toEqual([{ kurdishSign: 'hear' }]);
  });

  it('is taken off as easily as it was put on', async () => {
    const client = own('speak');
    fireEvent.click(screen.getByTestId('profile-sign'));
    expect((await screen.findByTestId('sign-speak')).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('sign-off'));
    expect(await screen.findByRole('button', { name: en['kurdishYou.title'] })).toBeTruthy();
    expect(sent(client)).toEqual([{ kurdishSign: null }]);
  });

  it('does not save the answer already given', async () => {
    const client = own('voice');
    fireEvent.click(screen.getByTestId('profile-sign'));
    fireEvent.click(await screen.findByTestId('sign-voice'));
    expect(await screen.findByTestId('profile-sign')).toBeTruthy();
    expect(sent(client)).toEqual([]);
  });

  it('puts the last answer back and says so when it could not be saved', async () => {
    const said = watchNotices();
    own('start', fail({ kind: 'network' } as never));
    fireEvent.click(screen.getByTestId('profile-sign'));
    fireEvent.click(await screen.findByTestId('sign-speak'));
    await waitFor(() => expect(said).toHaveBeenCalledWith(en['error.offline']));
    expect(screen.getByRole('button', { name: `${en['kurdishYou.title']}, ${en['kurdishYou.start']}` })).toBeTruthy();
  });

  it('is not there for a server that does not know it', () => {
    own(undefined);
    expect(screen.queryByTestId('profile-sign')).toBeNull();
  });
});

describe('Kurdish and you, as a friend reads it', () => {
  it('says each answer in the person’s own words', () => {
    for (const sign of KURDISH_SIGNS) {
      renderWithProviders(<FriendSign sign={sign} />);
      expect(screen.getByText(en[SIGN_WORDS[sign].says])).toBeTruthy();
      cleanup();
    }
  });
});
