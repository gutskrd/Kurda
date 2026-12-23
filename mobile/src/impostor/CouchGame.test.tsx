// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessibilityInfo, Alert } from 'react-native';
import { fakeClient, fail, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { rememberCourseDialect, resetCourseDialect } from '../learn/courseDialect';
import { forgetPartyOffers } from '../party/offer';
import { navigation } from '../play/testing/navigation';
import { forgetImpostorCategories } from './categories';
import { CouchGame } from './CouchGame';
import { ImpostorScreen } from './ImpostorScreen';

/**
 * Xapînok on one phone from the way in to the score: the setup and what it asks the server for (never a name), each
 * card shown only while pressed, the clues, both kinds of vote, the caught impostor's guess, the reveal and the next
 * game, then taps that can be taken back, the second vote with two impostors, and the learner's own Kurdish first.
 */

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../realtime/useUserEvents', () => ({ useUserEvents: () => undefined }));
vi.mock('../realtime/RealtimeProvider', () => ({
  useRealtimeState: () => 'open',
  useRealtimeReconnect: () => undefined,
  useRealtime: () => null,
  useRealtimeListener: () => undefined,
}));

// Several tests play a whole game through, which can take longer than the default five seconds on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  // The test renderer reports a screen reader as always on; on a phone it usually is not.
  vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
  forgetPartyOffers();
  forgetImpostorCategories();
  resetCourseDialect();
});

// Stand-in Kurdish for the fixtures, never shown to a learner.
const card = (word: string, twin: string | null = 'kûçik') => ({
  word,
  meanings: { en: `the ${word}` },
  hint: { ku: 'heywan', meanings: { en: 'animal' } },
  decoys: ['hesp', 'mişk', 'ker'],
  twin: twin ? { word: twin, meanings: { en: 'dog' } } : null,
});
const offer = {
  dialect: 'kmr',
  difficulties: [
    {
      difficulty: 'beginner',
      cards: 20,
      categories: [
        { slug: 'animals', ku: 'heywan', meanings: { en: 'animal' }, cards: 12 },
        { slug: 'food', ku: 'xwarin', meanings: { en: 'food' }, cards: 6 },
      ],
    },
  ],
};
const none = { dialect: 'ckb', difficulties: [] };
const DECK = 'POST /games/impostor/couch/deck';

const offered = (deck: unknown = ok({ dialect: 'kmr', cards: [card('pisîk'), card('hirç')] })) => ({
  'GET /games/impostor/couch?dialect=kmr': ok(offer),
  'GET /games/impostor/couch?dialect=ckb': ok(none),
  [DECK]: deck as never,
});

const NAMES = ['Azad', 'Berfîn', 'Ciwan', 'Dîlan'];
const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const choose = (group: string, chip: string | RegExp): void => {
  fireEvent.click(within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name: chip }));
};

/** The rules wait folded under the three steps: this unfolds them, once. */
const openRules = (): void => {
  if (screen.getByRole('button', { name: 'Rules' }).getAttribute('aria-expanded') !== 'true') press('Rules');
};

/** The setup filled in with four names and whatever choices a test asks for (the rules unfolded for them), and the cards dealt. */
async function start(chips: Array<[group: string, chip: string | RegExp]> = []): Promise<void> {
  await screen.findByRole('button', { name: 'Deal the cards' });
  for (const [i, name] of NAMES.entries()) fireEvent.change(screen.getByLabelText(`Player ${i + 1}`), { target: { value: name } });
  if (chips.length > 0) openRules();
  for (const [group, chip] of chips) choose(group, chip);
  press('Deal the cards');
}

/** A finger down on the card's button and, later, up again: the two halves of a hold. */
const fingerDown = (): void => {
  fireEvent.mouseDown(screen.getByRole('button', { name: 'Hold to see your card' }), { button: 0, buttons: 1 });
};
const fingerUp = (): void => {
  fireEvent.mouseUp(screen.getByRole('button', { name: 'Hold to see your card' }), { button: 0 });
};
const cardOf = (name: string): HTMLElement => screen.getByLabelText(`${name}’s card`);

/** The phone taken by the player it was passed to, their card read while pressed, and hidden again. Answers what the card said. */
async function readCard(name: string): Promise<string> {
  press(await screen.findByText(`I’m ${name}`).then(() => `I’m ${name}`));
  fingerDown();
  await waitFor(() => expect(cardOf(name).textContent).not.toBe(''));
  const text = cardOf(name).textContent ?? '';
  fingerUp();
  await waitFor(() => expect(cardOf(name).textContent).toBe(''));
  press('Hide it and pass on');
  return text;
}

/** Every card read, in seat order: what each said. */
async function dealRound(): Promise<string[]> {
  const cards: string[] = [];
  for (const name of NAMES) cards.push(await readCard(name));
  return cards;
}

const NO_CLOCKS: Array<[string, string]> = [
  ['Time per clue', 'No clock'],
  ['Time to talk', 'No clock'],
];

/**
 * Clocks a test can move on that still run by themselves a millisecond at a time, so the moment to take a tap back, or
 * a vote's clock, can be let pass at once.
 */
function quickClock(): void {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
}

/** The moment to take a tap back over, or as much time as a test asks for. */
function momentPasses(ms = 3_000): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** One private vote: the phone taken by the voter, and the seat they name. */
async function castVote(voter: string, suspect: string): Promise<void> {
  press(await screen.findByText(`I’m ${voter}`).then(() => `I’m ${voter}`));
  press(`Vote for ${suspect}`);
}

/** The caught impostor handed the phone, choosing a word and saying it is their answer. */
async function guess(impostor: string, word: string): Promise<void> {
  press(await screen.findByText(`I’m ${impostor}`).then(() => `I’m ${impostor}`));
  press(word);
  press('Yes, that’s my answer');
}

describe('the way in', () => {
  it('is the first thing to press on the start, opens the game for one phone, and the back arrow returns', async () => {
    testAuth.client = fakeClient({
      ...offered(),
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      'GET /games/availability?dialect=kmr': ok({ dialect: 'kmr', games: [{ id: 'impostor', available: true, difficulties: ['beginner'], levels: {}, levelled: true, minimum: 12 }] }),
      'GET /games/availability?dialect=ckb': ok({ dialect: 'ckb', games: [] }),
    });
    renderWithProviders(<ImpostorScreen onExit={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'One word. One impostor. Who’s bluffing?' })).toBeTruthy();
    // The game with friends is on the table too, but it is not the first thing asked.
    expect(screen.getByRole('button', { name: 'With friends' })).toBeTruthy();
    press('Play on this phone');
    expect(await screen.findByRole('button', { name: 'Deal the cards' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'On one phone' })).toBeTruthy();
    expect(screen.getByText('Sitting together? Pass one phone round the room: 3 to 10 players, and the clues are said out loud.')).toBeTruthy();
    press('Back');
    expect(await screen.findByRole('button', { name: 'Play on this phone' })).toBeTruthy();
  });

  it('opens the setup with the way to play or the category that was pressed on the start', async () => {
    testAuth.client = fakeClient({
      ...offered(),
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      'GET /games/availability?dialect=kmr': ok({ dialect: 'kmr', games: [{ id: 'impostor', available: true, difficulties: ['beginner'], levels: {}, levelled: true, minimum: 12 }] }),
      'GET /games/availability?dialect=ckb': ok({ dialect: 'ckb', games: [] }),
    });
    renderWithProviders(<ImpostorScreen onExit={() => undefined} />);
    // Each way to play is a card that says what the impostor is told.
    press(await screen.findByText('Odd word out').then(() => /^Odd word out\. The impostor has a different word/));
    await screen.findByRole('button', { name: 'Deal the cards' });
    expect(screen.getByRole('radio', { name: /^Odd word out/ }).getAttribute('aria-checked')).toBe('true');
    press('Back');
    // And each category a picture with its Kurdish name and what it means.
    press(await screen.findByRole('button', { name: 'xwarin · food' }).then(() => 'xwarin · food'));
    await screen.findByRole('button', { name: 'Deal the cards' });
    expect(within(screen.getByRole('radiogroup', { name: 'Category' })).getByRole('radio', { name: 'xwarin · food' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: /^Classic/ }).getAttribute('aria-checked')).toBe('true');
  });

  it('says plainly where no variety has the cards for it', async () => {
    testAuth.client = fakeClient({ 'GET /games/impostor/couch?dialect=kmr': ok(none), 'GET /games/impostor/couch?dialect=ckb': ok({ ...none, dialect: 'ckb' }) });
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    expect(await screen.findByText('Xapînok isn’t offered in Kurmancî or Soranî yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Deal the cards' })).toBeNull();
  });

  it('says the cards could not load when the offer cannot be read, and reads it again on Try again', async () => {
    let reachable = false;
    testAuth.client = fakeClient({
      'GET /games/impostor/couch?dialect=kmr': () => (reachable ? ok(offer) : fail({ kind: 'network', status: 0 })),
      'GET /games/impostor/couch?dialect=ckb': ok(none),
    });
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    expect(await screen.findByText('The cards couldn’t load. Check your connection and try again.')).toBeTruthy();
    expect(screen.queryByText('Xapînok isn’t offered in Kurmancî or Soranî yet.')).toBeNull();
    reachable = true;
    press('Try again');
    expect(await screen.findByRole('button', { name: 'Deal the cards' })).toBeTruthy();
  });
});

describe('the setup', () => {
  it('asks the server for cards by variety, level and category, and never for anything about the room', async () => {
    const client = fakeClient(offered());
    testAuth.client = client;
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await screen.findByRole('button', { name: 'Deal the cards' });
    choose('Category', /heywan/);
    await start();
    expect(await screen.findByText('Pass the phone to Azad')).toBeTruthy();
    const sent = client.calls.filter((c) => c.method === 'POST');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toEqual({ dialect: 'kmr', difficulty: 'beginner', category: 'animals' });
    expect(JSON.stringify(client.calls)).not.toContain('Azad');
    // where it is offered was asked once, for both varieties
    expect(client.calls.filter((c) => c.method === 'GET' && c.path.startsWith('/games/impostor/couch')).map((c) => c.path)).toEqual(['/games/impostor/couch']);
  });

  it('keeps the names and the settings on the phone for next time, and nothing else', async () => {
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start([['Kind of game', /^In the dark/], ...NO_CLOCKS]);
    await screen.findByText('Pass the phone to Azad');
    const kept = JSON.parse(localStorage.getItem('hevalo_couch_v1')!);
    expect(kept).toEqual({ names: NAMES, settings: { way: 'blind', impostors: 1, rounds: 2, clueSeconds: 0, talkSeconds: 0, vote: 'secret' } });
    expect(localStorage.getItem('hevalo_couch_v1')).not.toContain('pisîk');

    cleanup();
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await waitFor(() => expect((screen.getByLabelText('Player 1') as HTMLInputElement).value).toBe('Azad'));
    // The kind of game chosen last time is chosen again.
    await waitFor(() => expect(screen.getByRole('radio', { name: /^In the dark/ }).getAttribute('aria-checked')).toBe('true'));
  });

  it('wants a name for everyone and no two alike, takes three to ten players, and a second impostor from six', async () => {
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await screen.findByRole('button', { name: 'Deal the cards' });
    for (const i of [0, 1]) fireEvent.change(screen.getByLabelText(`Player ${i + 1}`), { target: { value: 'Azad' } });
    press('Deal the cards');
    expect(await screen.findByText('Two players have the same name.')).toBeTruthy();

    expect(screen.queryByRole('radiogroup', { name: 'Impostors' })).toBeNull();
    press('Add a player');
    press('Add a player');
    expect(screen.getByRole('radiogroup', { name: 'Impostors' })).toBeTruthy();
    for (let n = 6; n < 10; n++) press('Add a player');
    expect(screen.queryByRole('button', { name: 'Add a player' })).toBeNull();
    for (let n = 10; n > 3; n--) press(`Remove Player ${n}`);
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
  });

  it('says so when the cards cannot be fetched, and deals nothing', async () => {
    testAuth.client = fakeClient(offered(fail({ status: 409, code: 'GAME_UNAVAILABLE' })));
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start();
    expect(await screen.findByText('The cards couldn’t load. Check your connection and try again.')).toBeTruthy();
    expect(screen.queryByText(/Pass the phone/)).toBeNull();
  });
});

describe('the phone going round', () => {
  it('shows a card only while it is pressed, the word to everyone but the impostor', async () => {
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start(NO_CLOCKS);
    // Between two players the screen says only whose turn it is.
    expect(await screen.findByText('Pass the phone to Azad')).toBeTruthy();
    expect(document.body.textContent).not.toContain('pisîk');
    press('I’m Azad');
    // Taken, the card is still face down, and cannot be passed on unread.
    expect(cardOf('Azad').textContent).toBe('');
    expect(screen.getByRole('button', { name: 'Hide it and pass on' })).toHaveProperty('disabled', true);
    fingerDown();
    await waitFor(() => expect(cardOf('Azad').textContent).not.toBe(''));
    // While it is up, the phone cannot be passed on with the card showing.
    expect(screen.getByRole('button', { name: 'Hide it and pass on' })).toHaveProperty('disabled', true);
    fingerUp();
    await waitFor(() => expect(cardOf('Azad').textContent).toBe(''));
    press('Hide it and pass on');
    expect(await screen.findByText('Pass the phone to Berfîn')).toBeTruthy();
  });

  it('turns the card face down when the app is no longer the one in front', async () => {
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start(NO_CLOCKS);
    press(await screen.findByText('I’m Azad').then(() => 'I’m Azad'));
    fingerDown();
    await waitFor(() => expect(cardOf('Azad').textContent).not.toBe(''));
    const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(cardOf('Azad').textContent).toBe(''));
    visible.mockRestore();
  });

  it('turns the card by a tap for someone listening to the phone, who cannot press and hold', async () => {
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start(NO_CLOCKS);
    press(await screen.findByText('I’m Azad').then(() => 'I’m Azad'));
    await act(async () => {});
    press('Hold to see your card');
    await waitFor(() => expect(cardOf('Azad').textContent).not.toBe(''));
    press('Hold to see your card');
    await waitFor(() => expect(cardOf('Azad').textContent).toBe(''));
    expect(screen.getByRole('button', { name: 'Hide it and pass on' })).toHaveProperty('disabled', false);
  });
});

describe('a round', () => {
  it('goes from the cards to the clues, a private vote, the caught impostor’s guess and the score, then deals the next card', async () => {
    quickClock();
    const client = fakeClient(offered());
    testAuth.client = client;
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start(NO_CLOCKS);
    const cards = await dealRound();
    const impostor = NAMES[cards.findIndex((c) => c.includes('impostor'))]!;
    expect(cards.filter((c) => c.includes('impostor'))).toHaveLength(1);
    expect(cards.filter((c) => c.includes('pisîk'))).toHaveLength(3);
    // The impostor is told the category, never the word.
    expect(cards.find((c) => c.includes('impostor'))).toContain('heywan');

    // Two rounds of clues, said out loud: the phone only says whose turn it is.
    expect(await screen.findByText('Round 1 of 2')).toBeTruthy();
    expect(screen.queryByRole('timer')).toBeNull();
    for (let i = 0; i < NAMES.length; i++) press('Next');
    expect(screen.getByText('Round 2 of 2')).toBeTruthy();
    for (let i = 0; i < NAMES.length; i++) press('Next');

    // No time to talk was chosen: straight to the vote, each in private.
    for (const name of NAMES) {
      press(await screen.findByText(`I’m ${name}`).then(() => `I’m ${name}`));
      expect(screen.getByText(`${name}, who is it?`)).toBeTruthy();
      expect(screen.queryByRole('button', { name: `Vote for ${name}` })).toBeNull();
      press(`Vote for ${name === impostor ? NAMES.find((n) => n !== impostor)! : impostor}`);
    }

    // The last vote is counted once its moment is over, and nothing is shown before then.
    expect(screen.getByText(`You voted for ${NAMES.at(-1) === impostor ? NAMES.find((n) => n !== impostor) : impostor}`)).toBeTruthy();
    expect(screen.queryByText(/was caught/)).toBeNull();
    momentPasses();

    // Caught: the phone goes to the impostor for one guess among four words.
    expect(await screen.findByText(`${impostor} was caught! Hand them the phone for one guess at the word.`)).toBeTruthy();
    press(`I’m ${impostor}`);
    for (const word of ['pisîk', 'hesp', 'mişk', 'ker']) expect(screen.getByRole('button', { name: word })).toBeTruthy();
    // A word tapped is asked about once more, and can be chosen again.
    press('mişk');
    expect(screen.getByRole('heading', { name: 'Your answer: mişk?' })).toBeTruthy();
    press('Choose again');
    press('hesp');
    press('Yes, that’s my answer');

    // Every card turned over, the word, who it was, the votes and the score.
    expect(await screen.findByText(`The impostor was ${impostor}`)).toBeTruthy();
    expect(screen.getByText('the pisîk')).toBeTruthy();
    expect(screen.getByText('Caught, and the guess was wrong: the table wins.')).toBeTruthy();
    expect(screen.getAllByText(/voted for/)).toHaveLength(4);
    const winner = NAMES.find((n) => n !== impostor)!;
    expect(screen.getByLabelText(new RegExp(`^${winner}: This game [1-9]`))).toBeTruthy();
    expect(screen.getByLabelText(`${impostor}: This game 0, Total 0`)).toBeTruthy();

    // The next game is the next card of the same batch: nothing more is fetched.
    press('Next game');
    expect(await screen.findByText('Game 2')).toBeTruthy();
    expect(client.calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    const next = await dealRound();
    expect(next.filter((c) => c.includes('hirç'))).toHaveLength(3);
  });

  it('counts down a clue and moves on by itself when the time is up', async () => {
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start([
      ['Time per clue', '15 s'],
      ['Time to talk', '1 min'],
    ]);
    await dealRound();
    await screen.findByText('Round 1 of 2');
    const first = screen.getByRole('heading', { name: /, your clue$/ }).textContent;
    expect(screen.getByRole('timer', { name: /seconds left/ })).toBeTruthy();
    expect(screen.getByText('0:15')).toBeTruthy();
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 16_000);
    await waitFor(() => expect(screen.getByRole('heading', { name: /, your clue$/ }).textContent).not.toBe(first));
    clock.mockRestore();
    // Once everyone has spoken twice, the room talks it over against a clock of its own.
    for (let said = 0; said < NAMES.length * 2 && !screen.queryByText('Talk it over'); said++) press('Next');
    expect(await screen.findByText('Talk it over')).toBeTruthy();
    expect(screen.getByText('1:00')).toBeTruthy();
    press('Go to the vote');
    expect(await screen.findByText('Pass the phone to Azad')).toBeTruthy();
  });

  it('takes the room’s one choice when the vote is by pointing, and says the votes were tied when they could not agree', async () => {
    quickClock();
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start([...NO_CLOCKS, ['The vote', 'By pointing']]);
    const cards = await dealRound();
    const impostor = NAMES[cards.findIndex((c) => c.includes('impostor'))]!;
    await screen.findByText('Round 1 of 2');
    press('Go to the vote');
    expect(await screen.findByText('Count to three and point!')).toBeTruthy();
    for (const name of NAMES) expect(screen.getByRole('button', { name })).toBeTruthy();
    press('We couldn’t agree');
    momentPasses();
    expect(await screen.findByText(`The impostor was ${impostor}`)).toBeTruthy();
    expect(screen.getByText('The votes were tied.')).toBeTruthy();
    expect(screen.getByText('The impostor slipped away.')).toBeTruthy();
    expect(screen.getByLabelText(new RegExp(`^${impostor}: This game [1-9]`))).toBeTruthy();
  });

  it('says who the room pointed at when it was not the impostor', async () => {
    quickClock();
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start([...NO_CLOCKS, ['The vote', 'By pointing']]);
    const cards = await dealRound();
    const wrong = NAMES[cards.findIndex((c) => !c.includes('impostor'))]!;
    await screen.findByText('Round 1 of 2');
    press('Go to the vote');
    press(await screen.findByText(wrong).then(() => wrong));
    momentPasses();
    expect(await screen.findByText(`The players voted out ${wrong}, but they weren’t the impostor.`)).toBeTruthy();
    expect(screen.getByText('The impostor slipped away.')).toBeTruthy();
  });

  it('gives the odd one out a card like anyone’s, with another word on it, and says both at the end', async () => {
    quickClock();
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start([...NO_CLOCKS, ['Kind of game', /^Odd word out/], ['The vote', 'By pointing']]);
    const cards = await dealRound();
    expect(cards.filter((c) => c.includes('impostor'))).toHaveLength(0);
    expect(cards.filter((c) => c.includes('pisîk'))).toHaveLength(3);
    const odd = NAMES[cards.findIndex((c) => c.includes('kûçik'))]!;
    await screen.findByText('Round 1 of 2');
    press('Go to the vote');
    press(odd);
    momentPasses();
    // Caught, the odd one out has no word to name: the cards turn at once.
    expect(await screen.findByText('The odd one out was found: the table wins.')).toBeTruthy();
    expect(screen.getByText(/The other word was/).textContent).toContain('kûçik');
  });

  it('ends the evening from the score, or goes back to change the game', async () => {
    quickClock();
    const onLeave = vi.fn();
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={onLeave} />);
    await start([...NO_CLOCKS, ['The vote', 'By pointing']]);
    await dealRound();
    await screen.findByText('Round 1 of 2');
    press('Go to the vote');
    press('We couldn’t agree');
    momentPasses();
    await screen.findByText('Next game');
    press('Change the game');
    expect(await screen.findByRole('button', { name: 'Deal the cards' })).toBeTruthy();
    expect((screen.getByLabelText('Player 1') as HTMLInputElement).value).toBe('Azad');
    press('Deal the cards');
    await dealRound();
    await screen.findByText('Round 1 of 2');
    press('Go to the vote');
    press('We couldn’t agree');
    momentPasses();
    press(await screen.findByText('Finish').then(() => 'Finish'));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('asks for a fresh batch without the words already played tonight', async () => {
    quickClock();
    const client = fakeClient(offered(ok({ dialect: 'kmr', cards: [card('pisîk')] })));
    testAuth.client = client;
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start([...NO_CLOCKS, ['The vote', 'By pointing']]);
    await dealRound();
    await screen.findByText('Round 1 of 2');
    press('Go to the vote');
    press('We couldn’t agree');
    momentPasses();
    press(await screen.findByText('Next game').then(() => 'Next game'));
    expect(await screen.findByText('Game 2')).toBeTruthy();
    expect(client.calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([
      { dialect: 'kmr', difficulty: 'beginner', category: null },
      { dialect: 'kmr', difficulty: 'beginner', category: null, exclude: ['pisîk'] },
    ]);
  });
});

describe('taking a tap back', () => {
  it('goes back to the clues from the vote for a moment, and then the way back is gone', async () => {
    quickClock();
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start(NO_CLOCKS);
    await dealRound();
    await screen.findByText('Round 1 of 2');
    const speaker = screen.getByRole('heading', { name: /, your clue$/ }).textContent;
    press('Go to the vote');
    expect(await screen.findByText('Pass the phone to Azad')).toBeTruthy();
    press('Undo');
    expect(screen.getByRole('heading', { name: speaker! })).toBeTruthy();
    press('Go to the vote');
    momentPasses();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.getByText('Pass the phone to Azad')).toBeTruthy();
  });

  it('takes a private vote back to the voter’s own screen, and never says whom it named to the next one', async () => {
    quickClock();
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start(NO_CLOCKS);
    await dealRound();
    await screen.findByText('Round 1 of 2');
    press('Go to the vote');
    press(await screen.findByText('I’m Azad').then(() => 'I’m Azad'));
    press('I can’t decide');
    expect(await screen.findByText('Pass the phone to Berfîn')).toBeTruthy();
    expect(screen.queryByText(/can’t decide|voted for/)).toBeNull();
    press('Undo');
    // Azad still has the phone: their own vote, not the screen that asks for it.
    expect(screen.getByRole('heading', { name: 'Azad, who is it?' })).toBeTruthy();
    press('Vote for Ciwan');
    expect(await screen.findByText('Pass the phone to Berfîn')).toBeTruthy();
  });

  it('holds the last vote for its moment, and taking it back shows nothing of what it would have', async () => {
    quickClock();
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start(NO_CLOCKS);
    const cards = await dealRound();
    const impostor = NAMES[cards.findIndex((c) => c.includes('impostor'))]!;
    await screen.findByText('Round 1 of 2');
    press('Go to the vote');
    for (const name of NAMES.slice(0, -1)) await castVote(name, name === impostor ? NAMES.find((n) => n !== name)! : impostor);
    press(await screen.findByText('I’m Dîlan').then(() => 'I’m Dîlan'));
    press('I can’t decide');
    expect(screen.getByText('I can’t decide')).toBeTruthy();
    press('Undo');
    expect(screen.getByRole('heading', { name: 'Dîlan, who is it?' })).toBeTruthy();
    momentPasses();
    // Nothing was counted: the vote is still Dîlan's to make.
    expect(screen.queryByText(/was caught|slipped away/)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Dîlan, who is it?' })).toBeTruthy();
  });
});

const SIX = ['Azad', 'Berfîn', 'Ciwan', 'Dîlan', 'Evîn', 'Firat'];

/** A game of six with two impostors, dealt and taken to the vote: who the impostors are, read off the cards. */
async function twoImpostors(chips: Array<[group: string, chip: string | RegExp]>): Promise<string[]> {
  await screen.findByRole('button', { name: 'Deal the cards' });
  press('Add a player');
  press('Add a player');
  for (const [i, name] of SIX.entries()) fireEvent.change(screen.getByLabelText(`Player ${i + 1}`), { target: { value: name } });
  choose('Impostors', '2');
  openRules();
  for (const [group, chip] of [['Rounds of clues', '1'], ...NO_CLOCKS, ...chips] as Array<[string, string | RegExp]>) choose(group, chip);
  press('Deal the cards');
  const cards: string[] = [];
  for (const name of SIX) cards.push(await readCard(name));
  await screen.findByText('Round 1 of 1');
  for (let i = 0; i < SIX.length; i++) press('Next');
  return SIX.filter((_, i) => cards[i]!.includes('You’re the impostor'));
}

describe('two impostors', () => {
  it('has the room vote again for the second once the first is caught, and pays for the catch', async () => {
    quickClock();
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    const [first, other] = await twoImpostors([['The vote', 'By pointing']]);
    press(await screen.findByText(first!).then(() => first!));
    momentPasses();
    await guess(first!, 'hesp');
    // What the second vote is for, and its clock, before anyone is named.
    expect(await screen.findByRole('heading', { name: 'One impostor is caught. Who is the other one?' })).toBeTruthy();
    expect(screen.getByText('Everyone else votes once more: 30 seconds.')).toBeTruthy();
    press('Go to the vote');
    expect(screen.getByRole('timer')).toBeTruthy();
    // The impostor already caught is not among those the room can name.
    expect(screen.queryByRole('button', { name: first! })).toBeNull();
    press(other!);
    momentPasses();
    expect(await screen.findByText(`${other} was caught!`)).toBeTruthy();
    const both = [first!, other!].sort((a, b) => SIX.indexOf(a) - SIX.indexOf(b));
    expect(screen.getByText(`The impostors were ${both[0]} and ${both[1]}`)).toBeTruthy();
    expect(screen.queryByText(/stayed hidden/)).toBeNull();
  });

  it('pays the impostor nobody found in time once the second vote’s clock runs out', async () => {
    quickClock();
    testAuth.client = fakeClient(offered());
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    const [first, other] = await twoImpostors([]);
    // Everyone names the first impostor, who names someone else.
    for (const name of SIX) await castVote(name, name === first ? SIX.find((n) => n !== first && n !== other)! : first!);
    momentPasses();
    await guess(first!, 'hesp');
    press(await screen.findByText('Go to the vote').then(() => 'Go to the vote'));
    // One vote is cast, for someone who is not the other impostor, and then the time is up.
    const voter = SIX.find((n) => n !== first)!;
    const wrong = SIX.find((n) => n !== first && n !== other && n !== voter)!;
    await castVote(voter, wrong);
    momentPasses(31_000);
    expect(await screen.findByText(`${other} stayed hidden to the end: +3.`)).toBeTruthy();
    expect(screen.getByText(`${voter} voted for ${wrong}`)).toBeTruthy();
    // Whoever had not voted when the clock ran out did not vote at all.
    for (const name of SIX.filter((n) => n !== first && n !== voter)) expect(screen.getByText(`${name} didn’t vote`)).toBeTruthy();
    expect(screen.getByLabelText(new RegExp(`^${other}: This game 3,`))).toBeTruthy();
  });
});

describe('the evening', () => {
  it('plays one round the plain way when a card has no odd word, says so, and goes back to the odd word after', async () => {
    quickClock();
    testAuth.client = fakeClient(offered(ok({ dialect: 'kmr', cards: [card('pisîk', null), card('hirç', 'rovî')] })));
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await start([...NO_CLOCKS, ['Kind of game', /^Odd word out/], ['The vote', 'By pointing']]);
    expect(await screen.findByText('No odd word this time, so this game is classic.')).toBeTruthy();
    const first = await dealRound();
    expect(first.filter((c) => c.includes('You’re the impostor'))).toHaveLength(1);
    await screen.findByText('Round 1 of 2');
    press('Go to the vote');
    press('We couldn’t agree');
    momentPasses();
    press(await screen.findByText('Next game').then(() => 'Next game'));
    expect(await screen.findByText('Game 2')).toBeTruthy();
    expect(screen.queryByText('No odd word this time, so this game is classic.')).toBeNull();
    const second = await dealRound();
    expect(second.filter((c) => c.includes('rovî'))).toHaveLength(1);
    expect(second.some((c) => c.includes('impostor'))).toBe(false);
  });

  it('opens the setup on the learner’s own Kurdish where the game is offered in it', async () => {
    rememberCourseDialect('ckb');
    const client = fakeClient({
      ...offered(),
      'GET /games/impostor/couch?dialect=ckb': ok({
        dialect: 'ckb',
        difficulties: [{ difficulty: 'beginner', cards: 20, categories: [{ slug: 'animals', ku: 'ئاژەڵ', meanings: { en: 'animal' }, cards: 12 }] }],
      }),
    });
    testAuth.client = client;
    renderWithProviders(<CouchGame onLeave={() => undefined} />);
    await screen.findByRole('button', { name: 'Deal the cards' });
    // Both varieties are offered, and the categories shown are the Soranî ones.
    expect(within(screen.getByRole('radiogroup', { name: 'Dialect' })).getAllByRole('radio')).toHaveLength(2);
    const categories = within(screen.getByRole('radiogroup', { name: 'Category' }));
    expect(categories.getByRole('radio', { name: /ئاژەڵ/ })).toBeTruthy();
    expect(categories.queryByRole('radio', { name: /heywan/ })).toBeNull();
    // And the cards are asked for in it.
    press('Deal the cards');
    await waitFor(() => expect(client.calls.find((c) => c.method === 'POST')?.body).toMatchObject({ dialect: 'ckb' }));
  });

  it('asks before a round under way is ended, keeps it on Keep playing, and goes back to the setup when it is ended', async () => {
    testAuth.client = fakeClient({
      ...offered(),
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
      'GET /games/availability?dialect=kmr': ok({ dialect: 'kmr', games: [{ id: 'impostor', available: true, difficulties: ['beginner'], levels: {}, levelled: true, minimum: 12 }] }),
      'GET /games/availability?dialect=ckb': ok({ dialect: 'ckb', games: [] }),
    });
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    renderWithProviders(<ImpostorScreen onExit={() => undefined} />);
    press(await screen.findByRole('button', { name: 'Play on this phone' }).then(() => 'Play on this phone'));
    await screen.findByRole('button', { name: 'Deal the cards' });
    await start(NO_CLOCKS);
    await screen.findByText('Pass the phone to Azad');
    // The iPhone's edge swipe is off meanwhile, so a stray one cannot take the round.
    expect(navigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
    press('Back');
    expect(alert).toHaveBeenCalledWith('End this game?', 'The cards and the points are not kept.', expect.any(Array));
    const [stay, end] = alert.mock.calls[0]![2]!;
    expect(stay).toMatchObject({ text: 'Keep playing', style: 'cancel' });
    expect(screen.getByText('Pass the phone to Azad')).toBeTruthy();
    act(() => end!.onPress!());
    expect(await screen.findByRole('button', { name: 'Deal the cards' })).toBeTruthy();
    expect(navigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
    // Nothing to lose now, so the same Back leaves for the start at once.
    press('Back');
    expect(await screen.findByRole('button', { name: 'Play on this phone' })).toBeTruthy();
    expect(alert).toHaveBeenCalledTimes(1);
  });
});
