import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MemoryThiefItemView, SoloSessionView } from '@kurda/shared';
import { MemoryThief } from './MemoryThief';
import { Games } from '../pages/Games';
import { jsonResponse, renderApp } from '../test/utils';

// the thief's ink lifts at once under reduced motion, so the gaps are there without waiting
beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

// stand-in passages for the stage, never shown to a learner
type Passage = Omit<MemoryThiefItemView, 'phase' | 'text' | 'parts' | 'tiles'> & {
  text: string;
  parts: NonNullable<MemoryThiefItemView['parts']>;
  tiles: string[] | null;
};
const item = (over: Partial<Passage> = {}): Passage => ({
  index: 0,
  kind: 'story',
  title: 'Rêwîtî',
  parts: [{ line: 0 }, { gap: 0 }, { text: ' li ber ' }, { gap: 1 }, { text: ' ye.' }],
  text: 'Gund li ber çiya ye.',
  speakers: [null],
  gaps: 2,
  studySeconds: 20,
  tiles: ['çiya', 'mal', 'gund', 'bajar'],
  level: 1,
  ...over,
});
/** A passage as the server sends it while it is studied: whole, and nothing of its gaps. */
const studied = (p: Passage): MemoryThiefItemView => ({ ...p, phase: 'study', parts: null, tiles: null });
/** The same once its study is over: its gaps and tiles, and never the passage again. */
const restored = (p: Passage): MemoryThiefItemView => ({ ...p, phase: 'restore', text: null });

const session = (passages: Passage[], dialect: 'kmr' | 'ckb' = 'kmr', phase: 'study' | 'restore' = 'study'): SoloSessionView<MemoryThiefItemView> & { passages: Passage[] } => ({
  id: '00000000-0000-4000-8000-0000000000cc',
  game: 'memory-thief',
  dialect,
  difficulty: 'beginner',
  items: passages.map(phase === 'study' ? studied : restored),
  passages,
  states: passages.map((_, i) => ({ index: i, attempts: 0, correct: false, firstTry: false, done: false })),
  maxAttempts: 2,
  finished: false,
  expiresAt: new Date(Date.now() + 3600_000).toISOString(),
});

interface Answer {
  index: number;
  answer: { gaps: string[] };
  attempt: number;
}

/** What the server says beyond the round: the day's free rounds, whether the reader is a known adult, and a refused start. */
interface Extra {
  plays?: unknown;
  knownAdult?: boolean;
  refuseStart?: { status: number; body: unknown };
}

function server(
  round: SoloSessionView<MemoryThiefItemView> & { passages: Passage[] },
  grade: (a: Answer) => unknown,
  available = true,
  finish: unknown = {},
  extra: Extra = {},
) {
  const sent: Answer[] = [];
  const begun: number[] = [];
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/me/daily-plays')) return extra.plays ? jsonResponse(200, extra.plays) : jsonResponse(404, { code: 'NOT_FOUND', message: 'none' });
      if (url.includes('/me'))
        return jsonResponse(200, {
          user: { id: 'me', username: 'ada', displayName: 'Ada', email: 'ada@example.com', emailVerified: true, knownAdult: extra.knownAdult ?? false },
        });
      if (url.includes('/games/availability'))
        return jsonResponse(200, {
          dialect: round.dialect,
          games: [{ id: 'memory-thief', available, difficulties: available ? ['beginner'] : [], levels: {}, levelled: true, minimum: 6 }],
        });
      if (url.includes('/games/solo/open')) return jsonResponse(200, { id: null });
      if (url.endsWith('/games/solo/sessions'))
        return extra.refuseStart ? jsonResponse(extra.refuseStart.status, extra.refuseStart.body) : jsonResponse(201, { ...round, passages: undefined });
      if (url.includes('/begin')) {
        const { index } = JSON.parse(String(init?.body)) as { index: number };
        begun.push(index);
        return jsonResponse(200, { item: restored(round.passages[index]!) });
      }
      if (url.includes('/answers')) {
        const body = JSON.parse(String(init?.body)) as Answer;
        sent.push(body);
        return jsonResponse(200, grade(body));
      }
      if (url.includes('/finish')) return jsonResponse(200, finish);
      return jsonResponse(200, {});
    }),
  );
  return Object.assign(sent, { begun });
}

const correction = (verdicts: Array<'right' | 'typo' | 'wrong'>, given: string[]) => ({
  words: [
    { gap: 0, term: 'Gund', meanings: { en: 'village' }, given: given[0], verdict: verdicts[0] },
    { gap: 1, term: 'çiya', meanings: { en: 'mountain' }, given: given[1], verdict: verdicts[1] },
  ],
});

describe('Dizê Bîrê', () => {
  it('opens on its three steps, and promises no XP for a game played alone', async () => {
    server(session([item()]), () => ({}));
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    expect(await screen.findByRole('heading', { name: 'Dizê Bîrê' })).toBeInTheDocument();
    expect(screen.getByText('Study the passage')).toBeInTheDocument();
    expect(screen.getByText('Words vanish')).toBeInTheDocument();
    expect(screen.getByText('Give them back')).toBeInTheDocument();
    // the level can be chosen, and nothing under it says what a round could pay
    expect(await screen.findByRole('radio', { name: 'Beginner' })).toBeChecked();
    expect(screen.queryByText(/Up to \d+ XP/)).toBeNull();
    expect(document.body).not.toHaveTextContent('XP');
  });

  /** One passage given back right at the first try, and the round finished with what the server says of it. */
  async function playRound(finish: unknown, extra: Extra = {}): Promise<void> {
    server(
      session([item()]),
      () => ({ index: 0, attempt: 1, correct: true, firstTry: true, done: true, hint: null, correction: correction(['right', 'right'], ['gund', 'çiya']), why: 'glossary', xp: 0, repeat: false }),
      true,
      finish,
      extra,
    );
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }));
    await userEvent.click(await screen.findByRole('button', { name: 'I’m ready' }));
    const tray = await screen.findByRole('group', { name: 'Words to give back' });
    await userEvent.click(within(tray).getByRole('button', { name: 'gund' }));
    await userEvent.click(within(tray).getByRole('button', { name: 'çiya' }));
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    await userEvent.click(await screen.findByRole('button', { name: 'See how it went' }));
    await screen.findByRole('heading', { name: 'Round finished' });
  }

  it('says how a round went and that the day counts, with no figure of XP and one line that a game alone earns none', async () => {
    await playRound({ correct: 1, total: 1, firstTry: 1, xp: 0, learningCounted: true, needed: 1, items: [{ index: 0, correct: true, firstTry: true, repeat: true }], streak: 3 });
    expect(screen.getByText('1 of 1 right')).toBeInTheDocument();
    expect(screen.getByText('On the first try: 1')).toBeInTheDocument();
    expect(screen.getByText('Today counts for your streak.')).toBeInTheDocument();
    expect(screen.getByText('Played alone, a game earns no XP. Play online with friends to earn it.')).toBeInTheDocument();
    // never a figure of it, not even a zero, and no word on answers that paid nothing for being repeated
    expect(screen.queryByText(/\+\s*\d+ XP/)).toBeNull();
    expect(screen.queryByText(/\d+ XP/)).toBeNull();
    expect(screen.queryByText('You answered these right recently, so no XP this time')).toBeNull();
  });

  it('offers no second round once the free one is played, saying when the next comes instead', async () => {
    const finish = { correct: 1, total: 1, firstTry: 1, xp: 0, learningCounted: true, needed: 1, items: [{ index: 0, correct: true, firstTry: true, repeat: false }], streak: 3 };
    await playRound(finish, { plays: { unlimited: false, used: [], resetsInSec: 5 * 3600 } });
    expect(screen.getByRole('status')).toHaveTextContent('Play again in 5 hours.');
    expect(screen.queryByRole('button', { name: 'Play again' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to games' })).toBeInTheDocument();
  });

  it('says what would make the day count when a round fell short, without a word on earning XP', async () => {
    await playRound({ correct: 1, total: 1, firstTry: 0, xp: 0, learningCounted: false, needed: 1, items: [{ index: 0, correct: true, firstTry: false, repeat: false }], streak: 3 });
    expect(screen.getByText('Get at least 1 right on the first try for today to count. This time: 0.')).toBeInTheDocument();
    expect(screen.queryByText(/to earn XP/)).toBeNull();
    expect(screen.queryByText('Today counts for your streak.')).toBeNull();
    expect(screen.getByText('Played alone, a game earns no XP. Play online with friends to earn it.')).toBeInTheDocument();
    expect(screen.queryByText(/\d+ XP/)).toBeNull();
  });

  it('says once today’s free round is played when the next comes, and holds Start back until then', async () => {
    server(session([item()]), () => ({}), true, {}, { plays: { unlimited: false, used: ['memory-thief'], resetsInSec: 3 * 3600 } });
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    expect(await screen.findByRole('status')).toHaveTextContent('You’ve played today’s free round of this game. Play again in 3 hours.');
    expect(await screen.findByRole('button', { name: 'Start' })).toBeDisabled();
    expect(screen.queryByText('Starting uses today’s free round of this game.')).toBeNull();
    // Hevalo+ is offered only to a reader known to be an adult
    expect(screen.queryByRole('link', { name: 'Play on with Hevalo+' })).toBeNull();
  });

  it('offers Hevalo+ beside that notice to a known adult', async () => {
    server(session([item()]), () => ({}), true, {}, { plays: { unlimited: false, used: ['memory-thief'], resetsInSec: 3 * 3600 }, knownAdult: true });
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    expect(await screen.findByRole('link', { name: 'Play on with Hevalo+' })).toHaveAttribute('href', '/app/plus');
  });

  it('says before the start that it uses the day’s free round, and says nothing of it to a member', async () => {
    server(session([item()]), () => ({}), true, {}, { plays: { unlimited: false, used: ['detective'], resetsInSec: 3600 } });
    const first = renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    expect(await screen.findByText('Starting uses today’s free round of this game.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
    first.unmount();

    server(session([item()]), () => ({}), true, {}, { plays: { unlimited: true, used: [], resetsInSec: 3600 } });
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    expect(await screen.findByRole('button', { name: 'Start' })).toBeEnabled();
    expect(screen.queryByText('Starting uses today’s free round of this game.')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('turns a start refused for the day into the same calm notice rather than an error', async () => {
    const refused = { status: 429, body: { code: 'DAILY_PLAY_USED', message: 'played', details: { game: 'memory-thief', retryAfterSec: 2 * 3600 } } };
    server(session([item()]), () => ({}), true, {}, { plays: { unlimited: false, used: [], resetsInSec: 2 * 3600 }, refuseStart: refused });
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    await screen.findByText('Starting uses today’s free round of this game.');
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Play again in 2 hours.');
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    expect(document.querySelector('.field-error')).toBeNull();
  });

  it('opens on the games’ stage: its emblem over its name, and one gold way in', async () => {
    server(session([item()]), () => ({}));
    const { container } = renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    const title = await screen.findByRole('heading', { name: 'Dizê Bîrê' });
    const hero = title.closest('.gs-hero');
    expect(hero).not.toBeNull();
    // the emblem is decoration: drawn, and hidden from a screen reader
    expect(hero!.querySelector('.gp-art')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.solo.gs')).not.toBeNull();
    const start = await screen.findByRole('button', { name: 'Start' });
    expect(start.className).toContain('gs-go');
  });

  it('shows the passage to study, takes its words, and lets them be given back from tiles', async () => {
    const sent = server(session([item()]), (a) =>
      a.attempt === 1
        ? { index: 0, attempt: 1, correct: false, firstTry: false, done: false, hint: { wrong: [1] }, correction: null, why: null, xp: 0, repeat: false }
        : {
            index: 0,
            attempt: 2,
            correct: true,
            firstTry: false,
            done: true,
            hint: null,
            correction: { ...correction(['right', 'right'], ['gund', 'çiya']), passage: { en: 'The village is below the mountain.\nA spring is in the village.' } },
            why: 'glossary',
            xp: 1,
            repeat: false,
          },
    );
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }));

    // the whole passage is on the page while it is studied, the time running
    const page = await screen.findByRole('article', { name: 'The passage' });
    expect(page).toHaveTextContent('Gund li ber çiya ye.');
    expect(screen.getByRole('timer', { name: '20 s to study' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Words to give back' })).toBeNull();

    // ready: the gaps are asked for once the study is over, never sent with the passage
    expect(sent.begun).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'I’m ready' }));
    expect(sent.begun).toEqual([0]);
    // the words are gone from the page, and gaps stand where they were
    expect(await screen.findByRole('button', { name: 'Missing word 1, empty' })).toBeInTheDocument();
    expect(page).not.toHaveTextContent('Gund');
    expect(page).not.toHaveTextContent('çiya');
    expect(screen.getByRole('button', { name: 'Missing word 2, empty' })).toBeInTheDocument();

    const tray = screen.getByRole('group', { name: 'Words to give back' });
    await userEvent.click(within(tray).getByRole('button', { name: 'gund' }));
    expect(screen.getByRole('button', { name: 'Missing word 1: gund' })).toBeInTheDocument();
    await userEvent.click(within(tray).getByRole('button', { name: 'mal' }));
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(sent[0]).toMatchObject({ index: 0, attempt: 1, answer: { gaps: ['gund', 'mal'] } });

    // the wrong gap glows again, emptied; the right one is kept
    expect(await screen.findByText('The glowing gaps are still wrong; the others are right.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Missing word 2, empty' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Missing word 1: gund' })).toBeInTheDocument();
    await userEvent.click(within(tray).getByRole('button', { name: 'çiya' }));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(sent[1]).toMatchObject({ attempt: 2, answer: { gaps: ['gund', 'çiya'] } });

    // the reveal: every word back in place, each with what it means
    const reveal = (await screen.findByRole('heading', { name: 'The words the thief took' })).closest('section')!;
    expect(within(reveal).getByText('village')).toBeInTheDocument();
    expect(within(reveal).getByText('mountain')).toBeInTheDocument();
    expect(screen.getByText(/glossary words/)).toBeInTheDocument();
    // and what the whole passage says, folded under the words, a line per line
    const meaning = within(reveal).getByText('What the passage says').closest('details')!;
    expect(meaning).not.toHaveAttribute('open');
    expect(meaning.querySelector('p')!.textContent).toBe('The village is below the mountain.\nA spring is in the village.');
  });

  it('empties a filled gap when it is tapped, and gives its tile back', async () => {
    server(session([item()]), () => ({}));
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }));
    await userEvent.click(await screen.findByRole('button', { name: 'I’m ready' }));
    const tray = await screen.findByRole('group', { name: 'Words to give back' });
    await userEvent.click(within(tray).getByRole('button', { name: 'bajar' }));
    expect(within(tray).queryByRole('button', { name: 'bajar' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Missing word 1: bajar' }));
    expect(screen.getByRole('button', { name: 'Missing word 1, empty' })).toBeInTheDocument();
    expect(within(tray).getByRole('button', { name: 'bajar' })).toBeInTheDocument();
    // Check waits for every gap
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
  });

  it('is typed at the advanced difficulty, a lost mark taken as a typo', async () => {
    const sent = server(session([item({ tiles: null })]), () => ({
      index: 0,
      attempt: 1,
      correct: true,
      firstTry: true,
      done: true,
      hint: null,
      correction: correction(['right', 'typo'], ['gund', 'ciya']),
      why: 'vocabulary',
      xp: 2,
      repeat: false,
    }));
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }));
    await userEvent.click(await screen.findByRole('button', { name: 'I’m ready' }));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Missing word 1' }), 'gund');
    await userEvent.type(screen.getByRole('textbox', { name: 'Missing word 2' }), 'ciya');
    // the gap shows what is typed as it is typed
    expect(screen.getByRole('button', { name: 'Missing word 2: ciya' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Kurdish letters' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(sent[0]).toMatchObject({ answer: { gaps: ['gund', 'ciya'] } });
    expect(await screen.findByText('Accepted, but mind the marks')).toBeInTheDocument();
    expect(screen.getByText(/your lessons teach/)).toBeInTheDocument();
    // a passage with no translation folds nothing away
    expect(screen.queryByText('What the passage says')).toBeNull();
  });

  it('opens a passage whose words already vanished on its gaps, with no study and nothing to lift', async () => {
    const sent = server(session([item()], 'kmr', 'restore'), () => ({}));
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('button', { name: 'Missing word 1, empty' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'I’m ready' })).toBeNull();
    const page = screen.getByRole('article', { name: 'The passage' });
    expect(page).toHaveTextContent('li ber');
    expect(page).not.toHaveTextContent('Gund');
    expect(within(screen.getByRole('group', { name: 'Words to give back' })).getByRole('button', { name: 'gund' })).toBeInTheDocument();
    expect(sent.begun).toEqual([]);
  });

  it('names who says each line of a conversation, and reads a Soranî page right to left', async () => {
    localStorage.setItem('hevalo.learn.courseDialect', 'sorani');
    server(
      session(
        [
          item({
            kind: 'conversation',
            title: null,
            text: 'تۆ دەچیت بۆ کوێ؟\nبۆ بازاڕ.',
            speakers: ['hamo', 'xezo'],
            parts: [{ line: 0 }, { text: 'تۆ دەچیت بۆ کوێ؟' }, { line: 1 }, { text: 'بۆ ' }, { gap: 0 }, { text: '.' }],
            gaps: 1,
            tiles: ['بازاڕ', 'ماڵ'],
          }),
        ],
        'ckb',
      ),
      () => ({}),
    );
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }));
    const page = await screen.findByRole('article', { name: 'The passage' });
    expect(page).toHaveAttribute('dir', 'rtl');
    expect(page).toHaveAttribute('lang', 'ckb');
    expect(within(page).getByText('Hamo')).toBeInTheDocument();
    expect(within(page).getByText('Xezo')).toBeInTheDocument();
    expect(within(page).getByText('From a conversation')).toBeInTheDocument();
  });
});

describe('Learn’s games list', () => {
  // a game is a stamp, and a game with one way in is that stamp, pressed: there is no Play on it to look for
  it('lists Dizê Bîrê as a stamp once it can be played, and the stamp opens it', async () => {
    server(session([item()]), () => ({}));
    renderApp(<Games />, ['/app/games']);
    const stamp = (await screen.findByRole('heading', { name: 'Dizê Bîrê' })).closest('article')!;
    expect(stamp).toHaveClass('gp-stamp');
    const way = await within(stamp).findByRole('link', { name: 'Dizê Bîrê, On your own. Study a real passage, then give back the words the thief took.' });
    expect(way).toHaveAttribute('href', '/app/games/memory-thief');
  });
});
