// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { useState } from 'react';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { ACCENT, type Mention, type MentionPerson } from '@kurda/shared';
import { navigation } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { watchNotices } from '../testing/notices';
import { TextInput } from '../theme/Text';
import { SnackBar } from '../theme/SnackBar';
import { MentionPeople, useMentioning, type Among } from './MentionPeople';
import { MentionText } from './MentionText';
import { useMentionsOf, useTakeOut, withActions } from './mentions';

patchReactNativeWeb({ reduceMotion: true });
const signedIn = testAuth.user;
beforeEach(() => {
  navigation.navigate.mockReset();
  navigation.popTo.mockReset();
  testAuth.user = { ...signedIn, id: 'me', username: 'rojda' };
});
afterEach(() => {
  cleanup();
  testAuth.user = signedIn;
  vi.restoreAllMocks();
});

const BERFIN: Mention = { name: 'berfin', userId: 'u1' };
const ME: Mention = { name: 'rojda', userId: 'me' };
const GREEN = { color: ACCENT.light.text };
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;

describe('a mentioned name', () => {
  it('is green and opens that person, while the words round it stay as they were', () => {
    renderWithProviders(<MentionText text="Bi @berfin û @nenas re" mentions={[BERFIN]} look={GREEN} testID="words" />);
    expect(screen.getByTestId('words').textContent).toBe('Bi @berfin û @nenas re');
    const name = screen.getByRole('link', { name: '@berfin' });
    expect(getComputedStyle(name).color).toBe(rgb(GREEN.color));
    fireEvent.click(name);
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u1' });
    // Nobody of that name can be mentioned here: plain words, and nothing to press.
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('that is your own opens your own tab', () => {
    renderWithProviders(<MentionText text="@Rojda were!" mentions={[ME]} look={GREEN} />);
    fireEvent.click(screen.getByRole('link', { name: '@Rojda' }));
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Profile' });
  });

  it('in a small picture of a post is green too, but the picture is pressed as one thing', () => {
    renderWithProviders(<MentionText text="Bi @berfin re" mentions={[BERFIN]} look={GREEN} live={false} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(getComputedStyle(screen.getByText('@berfin')).color).toBe(rgb(GREEN.color));
  });
});

describe('typing an "@"', () => {
  const person = (userId: string, username: string, displayName: string | null = null): MentionPerson => ({ userId, username, displayName, avatarUrl: null });
  let drawn = 0;
  function Field({ among }: { among?: Among }): React.JSX.Element {
    drawn += 1;
    const [words, setWords] = useState('');
    const naming = useMentioning(words, setWords, among);
    return (
      <>
        <MentionPeople of={naming} />
        <TextInput accessibilityLabel="Words" value={words} onChangeText={setWords} {...naming.field} />
      </>
    );
  }
  const field = () => screen.getByLabelText('Words') as HTMLInputElement;
  const type = (value: string) => fireEvent.change(field(), { target: { value } });
  const offered = () => screen.queryAllByRole('button').map((b) => b.getAttribute('aria-label')?.replace(/[\u2066-\u2069]/g, ''));

  it('offers the people it can stand for, and puts the chosen name in its place', async () => {
    testAuth.client = fakeClient({
      'GET /mentions/people?q=': ok({ people: [person('u1', 'berfin', 'Berfîn'), person('u2', 'baran')] }),
      'GET /mentions/people?q=bar': ok({ people: [person('u2', 'baran')] }),
    });
    renderWithProviders(<Field />);
    type('Silav');
    expect(offered()).toEqual([]);
    type('Silav @');
    await waitFor(() => expect(offered()).toEqual(['Berfîn, @berfin', '@baran']));
    type('Silav @bar');
    // Those of the last answer who still fit stand there until the new one is in.
    expect(offered()).toEqual(['@baran']);
    await act(async () => {
      fireEvent.click(screen.getByTestId('mention-pick-u2'));
    });
    expect(field().value).toBe('Silav @baran ');
    expect(offered()).toEqual([]);
  });

  it('draws the page once for a letter: a caret at the end of the words is no news', () => {
    testAuth.client = fakeClient({});
    renderWithProviders(<Field />);
    const caret = (at: number) => {
      field().setSelectionRange(at, at);
      fireEvent.select(field());
    };
    type('Silav');
    drawn = 0;
    caret(5);
    expect(drawn).toBe(0);
    type('Silav h');
    caret(7);
    expect(drawn).toBe(1);
    caret(2);
    expect(drawn).toBe(2);
  });

  it('asks for the people of the chat it is typed in', async () => {
    const client = fakeClient({ 'GET /mentions/people?q=&group=g1': ok({ people: [person('u1', 'berfin')] }) });
    testAuth.client = client;
    renderWithProviders(<Field among={{ group: 'g1' }} />);
    type('@');
    await waitFor(() => expect(offered()).toEqual(['@berfin']));
    expect(client.calls.map((c) => c.path)).toEqual(['/mentions/people?q=&group=g1']);
  });

  it('asks nothing for a guest, whose words nobody else reads', async () => {
    testAuth.user = { ...testAuth.user, guest: true };
    const client = fakeClient();
    testAuth.client = client;
    renderWithProviders(<Field />);
    type('@');
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(client.calls).toEqual([]);
  });
});

describe('taking your name out of somebody else’s words', () => {
  function Post({ id, mentions }: { id: string; mentions: Mention[] }): React.JSX.Element {
    const left = useMentionsOf('comment', id, mentions);
    const takeOut = useTakeOut('comment', id, mentions);
    return (
      <>
        <MentionText text="@rojda û @berfin" mentions={left} look={GREEN} />
        {takeOut ? <button onClick={takeOut}>Out</button> : null}
        <SnackBar />
      </>
    );
  }
  const names = () => screen.queryAllByRole('link').map((n) => n.textContent);

  it('makes it plain words at once, and Undo brings it back', async () => {
    const client = fakeClient({ 'PUT /mentions/comment/c1': ok({ ok: true }) });
    testAuth.client = client;
    renderWithProviders(<Post id="c1" mentions={[ME, BERFIN]} />);
    expect(names()).toEqual(['@rojda', '@berfin']);
    fireEvent.click(screen.getByText('Out'));
    expect(names()).toEqual(['@berfin']);
    expect(screen.queryByText('Out')).toBeNull();
    expect(await screen.findByText('Your name here no longer leads to you.')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByText('Undo'));
    });
    expect(names()).toEqual(['@rojda', '@berfin']);
    expect(client.calls.map((c) => c.body)).toEqual([{ shown: false }, { shown: true }]);
  });

  it('puts it back and says so when it cannot be saved', async () => {
    testAuth.client = fakeClient({ 'PUT /mentions/comment/c2': fail({ kind: 'network' }) });
    const said = watchNotices();
    renderWithProviders(<Post id="c2" mentions={[ME]} />);
    fireEvent.click(screen.getByText('Out'));
    expect(names()).toEqual([]);
    await waitFor(() => expect(names()).toEqual(['@rojda']));
    expect(said).toHaveBeenCalledTimes(1);
  });

  it('is not offered where only others are mentioned', () => {
    renderWithProviders(<Post id="c3" mentions={[BERFIN]} />);
    expect(screen.queryByText('Out')).toBeNull();
  });
});

describe('what is read as one element', () => {
  it('keeps its own actions and adds the people in its words', () => {
    const own = vi.fn();
    const open = vi.fn();
    const both = withActions({ accessibilityActions: [{ name: 'longpress' }], onAccessibilityAction: own }, [{ name: 'person u1', label: 'Berfîn', onPress: open }]);
    expect(both.accessibilityActions?.map((a) => a.name)).toEqual(['longpress', 'person u1']);
    const tell = (actionName: string) => both.onAccessibilityAction?.({ nativeEvent: { actionName } } as never);
    tell('person u1');
    expect(open).toHaveBeenCalledTimes(1);
    expect(own).not.toHaveBeenCalled();
    tell('longpress');
    expect(own).toHaveBeenCalledTimes(1);
  });
});
