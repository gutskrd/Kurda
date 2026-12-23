import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MemoryThiefItemView, SoloSessionView, SoloStanding } from '@kurda/shared';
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

function server(round: SoloSessionView<MemoryThiefItemView> & { passages: Passage[] }, grade: (a: Answer) => unknown, available = true, finish: unknown = {}, standing: SoloStanding = { id: null }, difficulties = ['beginner']) {
  const sent: Answer[] = [];
  const begun: number[] = [];
  const dealt: unknown[] = [];
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'ada', displayName: 'Ada', email: 'ada@example.com', emailVerified: true } });
      if (url.includes('/games/availability'))
        return jsonResponse(200, {
          dialect: round.dialect,
          games: [{ id: 'memory-thief', available, difficulties: available ? difficulties : [], levels: {}, levelled: true, minimum: 6 }],
        });
      if (url.includes('/games/solo/open')) return jsonResponse(200, standing);
      if (url.endsWith('/games/solo/sessions')) {
        dealt.push(JSON.parse(String(init?.body)));
        return jsonResponse(201, { ...round, passages: undefined });
      }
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
  return Object.assign(sent, { begun, dealt });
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
  async function playRound(finish: unknown, difficulties?: string[]): Promise<ReturnType<typeof server>> {
    const sent = server(
      session([item()]),
      () => ({ index: 0, attempt: 1, correct: true, firstTry: true, done: true, hint: null, correction: correction(['right', 'right'], ['gund', 'çiya']), why: 'glossary', xp: 0, repeat: false }),
      true,
      finish,
      undefined,
      difficulties,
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
    return sent;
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

  it('says before a round that it is the day’s shared one, and how the learner stands at that difficulty', async () => {
    server(session([item()]), () => ({}), true, {}, { id: null, today: ['beginner'], records: { beginner: { best: 4, of: 5, rounds: 6, won: 2 }, advanced: { best: 1, of: 5, rounds: 1, won: 0 } } });
    renderApp(<MemoryThief />, ['/app/games/memory-thief']);
    expect(await screen.findByText('Today’s round: the same for everyone')).toBeInTheDocument();
    expect(screen.getByText('Your best: 4/5')).toBeInTheDocument();
    expect(screen.getByText('Perfect rounds: 2')).toBeInTheDocument();
    expect(screen.queryByText('Your best: 1/5')).toBeNull();
  });

  it('says a personal best, the perfect rounds so far, and shares the day’s round without its words', async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    await playRound({
      correct: 1,
      total: 1,
      firstTry: 1,
      xp: 0,
      learningCounted: true,
      needed: 1,
      items: [{ index: 0, correct: true, firstTry: true, repeat: false }],
      streak: 3,
      day: '2026-12-23',
      record: { best: 1, of: 1, rounds: 2, won: 1, before: 0 },
    });
    expect(screen.getByText('Personal best!')).toBeInTheDocument();
    expect(screen.getByText('Perfect rounds: 1')).toBeInTheDocument();
    expect(screen.queryByText(/^Your best/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Share' }));
    expect(share).toHaveBeenCalledTimes(1);
    const { text } = share.mock.calls[0]![0];
    expect(text).toBe(`Look, my result in today’s Dizê Bîrê: 1/1! Can you beat me?\n\n🍏\n\n${window.location.origin}`);
    expect(text).not.toMatch(/gund|çiya/i);
    Reflect.deleteProperty(navigator, 'share');
  });

  it('shows the best still to beat after a lower round, and no Share on a round only this learner was dealt', async () => {
    await playRound({
      correct: 1,
      total: 1,
      firstTry: 0,
      xp: 0,
      learningCounted: false,
      needed: 1,
      items: [{ index: 0, correct: true, firstTry: false, repeat: false }],
      streak: 3,
      record: { best: 1, of: 1, rounds: 4, won: 0, before: 1 },
    });
    expect(screen.getByText('Your best: 1/1')).toBeInTheDocument();
    expect(screen.queryByText('Personal best!')).toBeNull();
    expect(screen.queryByText(/^Perfect rounds/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
  });

  it('offers the next difficulty after a round with nothing missed, and deals it', async () => {
    const all = ['beginner', 'intermediate', 'advanced'];
    const sent = await playRound({ correct: 1, total: 1, firstTry: 1, xp: 0, learningCounted: true, needed: 1, items: [{ index: 0, correct: true, firstTry: true, repeat: false }], streak: 3 }, all);
    await userEvent.click(screen.getByRole('button', { name: 'Switch to Intermediate' }));
    await screen.findByRole('button', { name: 'I’m ready' });
    expect(sent.dealt).toEqual([
      { game: 'memory-thief', dialect: 'kmr', difficulty: 'beginner' },
      { game: 'memory-thief', dialect: 'kmr', difficulty: 'intermediate' },
    ]);
  });

  it('offers another round straight away, with the way back to the games beside it', async () => {
    await playRound({ correct: 1, total: 1, firstTry: 1, xp: 0, learningCounted: true, needed: 1, items: [{ index: 0, correct: true, firstTry: true, repeat: false }], streak: 3 });
    expect(screen.getByRole('button', { name: 'Play again' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Back to games' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says what would make the day count when a round fell short, without a word on earning XP', async () => {
    await playRound({ correct: 1, total: 1, firstTry: 0, xp: 0, learningCounted: false, needed: 1, items: [{ index: 0, correct: true, firstTry: false, repeat: false }], streak: 3 });
    expect(screen.getByText('Get at least 1 right on the first try for today to count. This time: 0.')).toBeInTheDocument();
    expect(screen.queryByText(/to earn XP/)).toBeNull();
    expect(screen.queryByText('Today counts for your streak.')).toBeNull();
    expect(screen.getByText('Played alone, a game earns no XP. Play online with friends to earn it.')).toBeInTheDocument();
    expect(screen.queryByText(/\d+ XP/)).toBeNull();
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
  // a game is a stamp on the ring, and turned to the front its one way in is under it
  it('lists Dizê Bîrê as a stamp once it can be played, and its button opens it', async () => {
    server(session([item()]), () => ({}));
    renderApp(<Games />, ['/app/games']);
    await userEvent.click(await screen.findByRole('button', { name: /: Dizê Bîrê$/ }));
    expect(await screen.findByRole('heading', { name: 'Dizê Bîrê', level: 3 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dizê Bîrê, Play' })).toHaveAttribute('href', '/app/games/memory-thief');
  });
});
