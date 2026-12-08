import { describe, it, expect, vi, afterEach } from 'vitest';
const sounds = vi.hoisted(() => ({ play: vi.fn() }));
vi.mock('../lib/sounds', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/sounds')>()), playLessonSound: sounds.play }));
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Wordle } from './Wordle';
import { renderApp, jsonResponse } from '../test/utils';
import { onGameFinished, type GameFinished } from '../feedback/gameFinished';

afterEach(() => {
  vi.restoreAllMocks();
  sounds.play.mockReset();
  localStorage.clear();
});

const startedGame = {
  id: 'w1',
  mode: 'daily',
  difficulty: 'medium',
  status: 'playing',
  targetLength: 3,
  guesses: [],
  keyboard: {},
  remainingAttempts: 6,
  target: null,
  xpAwarded: null,
};

const wonGame = {
  ...startedGame,
  status: 'won',
  guesses: [{ guess: 'kar', letters: ['k', 'a', 'r'], feedback: ['green', 'green', 'green'] }],
  keyboard: { k: 'green', a: 'green', r: 'green' },
  remainingAttempts: 5,
  target: 'kar',
  // What the server sends for a game played alone.
  xpAwarded: 0,
};

/** What GET /wordle/today answers: games that can be gone back to, and the day's plays. */
function today(daily: unknown[] = [], plays: unknown = { unlimited: false, used: [], resetsInSec: 3 * 3600 }, practice: unknown = null) {
  return { daily, practice, plays };
}

/** Presses the start's Play button: nothing is asked for before it. */
async function play(name = 'Play today’s word'): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name }));
}

describe('Wordle', () => {
  it('starts a daily game and shows the on-screen keyboard', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/daily')) return jsonResponse(200, startedGame);
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();
    // The keyboard renders once the game has started.
    expect(await screen.findByRole('button', { name: 'k' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enter' })).toBeInTheDocument();
  });

  it('submits a guess and shows the win result', async () => {
    let guessBody: unknown = null;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/wordle/games/w1/guesses')) {
          guessBody = init?.body ? JSON.parse(init.body as string) : null;
          return jsonResponse(200, wonGame);
        }
        if (url.includes('/wordle/daily')) return jsonResponse(200, startedGame);
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();

    await userEvent.click(await screen.findByRole('button', { name: 'k' }));
    await userEvent.click(screen.getByRole('button', { name: 'a' }));
    await userEvent.click(screen.getByRole('button', { name: 'r' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enter' }));

    expect(guessBody).toMatchObject({ word: 'kar' });
    await waitFor(() => expect(screen.getByText(/solved it/i)).toBeInTheDocument());
    // Finding the word is a win, heard as one.
    expect(sounds.play).toHaveBeenCalledWith('reward');
  });

  it('shows no XP on the result of a game played alone, and says once where XP is earned', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        // A daily already played, opened again: its result is on the page at once.
        if (url.includes('/wordle/today')) return jsonResponse(200, today([wonGame]));
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    expect(await screen.findByText(/solved it/i)).toBeInTheDocument();
    expect(screen.getByText('Played alone, a game earns no XP. Play online with friends to earn it.')).toBeInTheDocument();
    // That line is the page's one mention of XP: no figure of it, not even a zero.
    expect(screen.queryByText(/\d+ XP/)).toBeNull();
    expect(screen.getAllByText(/XP/)).toHaveLength(1);
  });

  it('keeps that line off a game still being played', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/daily')) return jsonResponse(200, startedGame);
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();
    expect(await screen.findByRole('button', { name: 'k' })).toBeInTheDocument();
    expect(screen.queryByText(/XP/)).toBeNull();
  });

  it('shows the player’s figures under a finished game, in the page’s language', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/today')) return jsonResponse(200, today([wonGame]));
        if (url.includes('/wordle/stats')) return jsonResponse(200, { played: 1240, winPercentage: 83, currentStreak: 3, longestStreak: 9, averageGuesses: 3.75 });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    const figures = await screen.findByRole('region', { name: 'Statistics' });
    const read = within(figures);
    expect(read.getByText('1,240')).toBeInTheDocument();
    expect(read.getByText('83')).toBeInTheDocument();
    expect(read.getByText('9')).toBeInTheDocument();
    expect(read.getByText('3.8')).toBeInTheDocument();
    // "Avg" is for the eye; the label read out is whole.
    expect(read.getByText('Average guesses to win')).toHaveClass('sr-only');
  });

  it('reads the figures only once a game is over, so they count it', async () => {
    let asked = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/games/w1/guesses')) return jsonResponse(200, wonGame);
        if (url.includes('/wordle/daily')) return jsonResponse(200, startedGame);
        if (url.includes('/wordle/stats')) {
          asked += 1;
          return jsonResponse(200, { played: 1, winPercentage: 100, currentStreak: 1, longestStreak: 1, averageGuesses: 1 });
        }
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();
    await userEvent.click(await screen.findByRole('button', { name: 'k' }));
    expect(asked).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'a' }));
    await userEvent.click(screen.getByRole('button', { name: 'r' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enter' }));
    expect(await screen.findByRole('region', { name: 'Statistics' })).toBeInTheDocument();
    expect(asked).toBe(1);
  });

  it('shows no figures before the first game, nor an average before the first win', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/today')) return jsonResponse(200, today([{ ...wonGame, status: 'lost', target: 'kar' }]));
        if (url.includes('/wordle/stats')) return jsonResponse(200, { played: 2, winPercentage: 0, currentStreak: 0, longestStreak: 0, averageGuesses: 0 });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    const figures = await screen.findByRole('region', { name: 'Statistics' });
    expect(within(figures).getByText('—')).toBeInTheDocument();
  });

  it('shows a friendly message when the word pool is empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/daily')) return jsonResponse(503, { code: 'EMPTY_POOL', message: 'no words' });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();
    expect(await screen.findByText(/no puzzles at this difficulty/i)).toBeInTheDocument();
  });
});

// Web-race-rating: the physical keyboard, and telling the rating box.
describe('Peyvok and the keyboard in front of you', () => {
  function stubGame(first: unknown, afterGuess: unknown = wonGame): { guesses: unknown[] } {
    const seen = { guesses: [] as unknown[] };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/wordle/games/w1/guesses')) {
          seen.guesses.push(JSON.parse(init!.body as string));
          return jsonResponse(200, afterGuess);
        }
        if (url.includes('/wordle/today')) return jsonResponse(200, today((first as { status: string }).status === 'playing' ? [] : [first]));
        if (url.includes('/wordle/daily')) return jsonResponse(200, first);
        return jsonResponse(200, {});
      }),
    );
    return seen;
  }

  it('takes letters typed with AltGr or Option, and Enter, from the physical keyboard', async () => {
    const seen = stubGame(startedGame);
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();
    await screen.findByRole('button', { name: 'k' });

    fireEvent.keyDown(window, { key: 'k' });
    fireEvent.keyDown(window, { key: 'ê', ctrlKey: true, altKey: true });
    fireEvent.keyDown(window, { key: 'r' });
    fireEvent.keyDown(window, { key: 'Enter' });

    await waitFor(() => expect(seen.guesses).toEqual([{ word: 'kêr' }]));
  });

  it('tells the rating box about a game played to its end', async () => {
    stubGame(startedGame);
    const heard: GameFinished[] = [];
    const stop = onGameFinished((e) => heard.push(e));
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();

    await userEvent.click(await screen.findByRole('button', { name: 'k' }));
    await userEvent.click(screen.getByRole('button', { name: 'a' }));
    await userEvent.click(screen.getByRole('button', { name: 'r' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enter' }));
    await screen.findByText(/solved it/i);
    stop();

    expect(heard).toEqual([{ game: 'wordle', gaveUp: false }]);
  });

  it('says nothing of a daily game opened again after it was played', async () => {
    stubGame(wonGame);
    const heard: GameFinished[] = [];
    const stop = onGameFinished((e) => heard.push(e));
    renderApp(<Wordle />, ['/app/games/peyvok']);

    await screen.findByText(/solved it/i);
    stop();

    expect(heard).toEqual([]);
  });

  // Each refusal shakes the row, alternating between two class names since a class already present does not replay.
  it('shakes the row a guess was refused in, and again for the next refusal', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (url.includes('/wordle/daily') ? jsonResponse(200, startedGame) : jsonResponse(200, {}))),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();

    await userEvent.click(await screen.findByRole('button', { name: 'k' }));
    expect(document.querySelector('.wordle-row.is-refused')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Enter' }));
    expect(await screen.findByText('Enter 3 letters.')).toBeInTheDocument();
    expect(document.querySelector('.wordle-row.is-refused')).toHaveClass('is-shake-a');

    await userEvent.click(screen.getByRole('button', { name: 'Enter' }));
    await waitFor(() => expect(document.querySelector('.wordle-row.is-refused')).toHaveClass('is-shake-b'));
    // Only the row being typed in: the empty ones under it stay still.
    expect(document.querySelectorAll('.wordle-row.is-refused')).toHaveLength(1);
  });

  it('turns over the row a guess was judged in, and marks the one that found the word', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/games/w1/guesses')) return jsonResponse(200, wonGame);
        if (url.includes('/wordle/daily')) return jsonResponse(200, startedGame);
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();

    for (const key of ['k', 'a', 'r', 'Enter']) await userEvent.click(await screen.findByRole('button', { name: key }));
    await screen.findByText(/solved it/i);
    const judged = document.querySelector('.wordle-row.is-judged');
    expect(judged).toHaveClass('is-found');
    // Each tile knows its place in the row, which is what staggers the turn.
    expect([...judged!.querySelectorAll<HTMLElement>('.wordle-cell')].map((cell) => cell.style.getPropertyValue('--i'))).toEqual(['0', '1', '2']);
  });

  // Only the difficulty is remembered: a remembered practice would start a game, so the page opens on today's word.
  it('opens on today’s word at the difficulty last played on this device, and asks for nothing until Play', async () => {
    const started: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const at = url.indexOf('/wordle/');
        if (at >= 0 && init?.method === 'POST') {
          started.push(`${url.slice(at)} ${(JSON.parse(String(init.body)) as { difficulty: string }).difficulty}`);
          return jsonResponse(200, { ...startedGame, mode: 'practice', difficulty: 'hard' });
        }
        return jsonResponse(200, {});
      }),
    );
    const first = renderApp(<Wordle />, ['/app/games/peyvok']);
    await userEvent.click(await screen.findByRole('tab', { name: 'Practice' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Hard' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Easy' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Hard' }));
    // Browsing the chips starts nothing, so it spends nothing.
    expect(started).toEqual([]);
    await play('Play a practice word');
    await waitFor(() => expect(started).toEqual(['/wordle/practice hard']));
    first.unmount();

    started.length = 0;
    renderApp(<Wordle />, ['/app/games/peyvok']);
    expect(await screen.findByRole('button', { name: 'Play today’s word' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Daily' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Hard' })).toHaveAttribute('aria-selected', 'true');
    expect(started).toEqual([]);
  });
});

/* The quiet Share under the result, as on the phone: the grid with the score and the site's address, never a guess or the word. */
describe('Peyvok’s result, shared', () => {
  const SITE = window.location.origin;

  /** A device with a share sheet; a finished `daily` is today's, reopened, and `practice` is what Play gives a member. */
  function open(games: { daily?: unknown; practice?: unknown }): () => string {
    const share = vi.fn(async (_data: ShareData) => undefined);
    vi.stubGlobal('navigator', { ...navigator, share, clipboard: navigator.clipboard });
    const reopened = games.daily && (games.daily as { status: string }).status !== 'playing' ? [games.daily] : [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/today')) return jsonResponse(200, today(reopened, { unlimited: true, used: [], resetsInSec: 600 }));
        if (url.includes('/wordle/daily')) return jsonResponse(200, games.daily ?? startedGame);
        if (url.includes('/wordle/practice')) return jsonResponse(200, games.practice ?? startedGame);
        if (url.includes('/me')) return jsonResponse(200, { user: { id: 'u-4471', username: 'rojda', emailVerified: true } });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    return () => (share.mock.calls[0]?.[0] as ShareData | undefined)?.text ?? '';
  }

  afterEach(() => vi.unstubAllGlobals());

  it('shares the day’s word as news and a challenge, its guesses as rows of fruit and the game’s address with the score', async () => {
    const said = open({ daily: wonGame });
    await screen.findByText(/solved it/i);
    const share = screen.getByRole('button', { name: 'Share' });
    expect(share).toHaveClass('btn-secondary');
    await userEvent.click(share);
    expect(said()).toBe(`Look, I just solved today’s Peyvok in 1/6! Can you beat me?\n\n🍏🍏🍏\n\n${SITE}/win/peyvok/1-6?l=en`);
  });

  it('gives nothing of the word away, and nothing of who played', async () => {
    const said = open({ daily: wonGame });
    await screen.findByText(/solved it/i);
    await userEvent.click(screen.getByRole('button', { name: 'Share' }));
    const text = said();
    expect(text.length).toBeGreaterThan(0);
    // "kar" was the guess and the word.
    expect(text).not.toMatch(/kar/i);
    for (const theirs of ['rojda', 'u-4471', '/users/', '@']) expect(text).not.toContain(theirs);
    // One address, and it is the word game's own page, which is about nobody.
    expect(text.match(/https?:\/\/\S+/g)).toEqual([`${SITE}/win/peyvok/1-6?l=en`]);
  });

  it('shares a practice word that was not found as one that got the better of the player, under the way to play again', async () => {
    const miss = { guess: 'mal', letters: ['m', 'a', 'l'], feedback: ['gray', 'green', 'gray'] };
    const lostGame = { ...startedGame, mode: 'practice', difficulty: 'hard', status: 'lost', guesses: Array.from({ length: 6 }, () => miss), remainingAttempts: 0, target: 'kar', xpAwarded: 0 };
    localStorage.setItem('hevalo_peyvok_choice', JSON.stringify({ difficulty: 'hard' }));
    const said = open({ practice: lostGame });
    await userEvent.click(await screen.findByRole('tab', { name: 'Practice' }));
    await play('Play a practice word');
    await screen.findByText(/out of tries/i);
    // Playing again stays the result's main button, and Share comes after it.
    const again = screen.getByRole('button', { name: 'Play again' });
    const share = screen.getByRole('button', { name: 'Share' });
    expect(again).toHaveClass('btn-primary');
    expect(again.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(share);
    expect(said()).toBe(`This Peyvok got the better of me… can you crack it?\n\n${Array.from({ length: 6 }, () => '⚪🍏⚪').join('\n')}\n\n${SITE}/win/peyvok/practice-x-6?l=en`);
    expect(said()).not.toMatch(/kar/i);
  });

  it('offers no Share while the game is still being played', async () => {
    open({ daily: startedGame });
    await play();
    await screen.findByRole('button', { name: 'k' });
    expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
  });
});

/*
 * The result names the word with its meaning from that word's own card, and Save to vocabulary saves it by the game, so
 * the server keeps exactly that word and counts it once.
 */
describe('Peyvok’s word, once the game is over', () => {
  const card = { entryId: 'e-kar', meanings: { en: 'work', ku: 'kar', de: 'Arbeit' }, saved: false };

  it('shows what the word means in the reader’s language, and saves it to the vocabulary by the game', async () => {
    localStorage.setItem('hevalo_locale', 'de');
    const saved: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/wordle/games/w1/save') && init?.method === 'POST') {
          saved.push(url.slice(url.indexOf('/wordle/')));
          return jsonResponse(200, { saved: true, scheduled: true, wordsLearned: 4 });
        }
        if (url.includes('/wordle/today')) return jsonResponse(200, today([{ ...wonGame, word: card }]));
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);

    expect(await screen.findByText('Arbeit')).toBeInTheDocument();
    // The German words arrive with their catalogue, a moment after the page.
    const save = await screen.findByRole('button', { name: 'Zum Wortschatz hinzufügen' });
    expect(save).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(save);

    expect(saved).toEqual(['/wordle/games/w1/save']);
    const done = await screen.findByRole('button', { name: 'Zum Wortschatz hinzugefügt' });
    expect(done).toHaveAttribute('aria-pressed', 'true');
    expect(done).toBeDisabled();
  });

  it('shows the word saved at once, and unsaved with the reason when the vocabulary is full', async () => {
    let answer!: (res: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/wordle/games/w1/save') && init?.method === 'POST') return new Promise<Response>((r) => (answer = r));
        if (url.includes('/wordle/today')) return jsonResponse(200, today([{ ...wonGame, word: card }]));
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);

    await userEvent.click(await screen.findByRole('button', { name: 'Save to vocabulary' }));
    expect(screen.getByRole('button', { name: 'Saved to vocabulary' })).toHaveAttribute('aria-pressed', 'true');
    answer(jsonResponse(409, { code: 'LIMIT_REACHED', message: 'full', details: { limit: 'saved_words', max: 2000 } }));
    expect(await screen.findByRole('button', { name: 'Save to vocabulary' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/Your vocabulary is full/)).toBeInTheDocument();
  });

  it('opens a word saved before as saved, and falls back to English where the reader’s language has no meaning', async () => {
    localStorage.setItem('hevalo_locale', 'nl');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/today')) return jsonResponse(200, today([{ ...wonGame, word: { ...card, saved: true } }]));
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);

    expect(await screen.findByText('work')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Toegevoegd aan je woordenschat' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('never gives the word as its own meaning: a Kurmancî reader is shown the English instead', async () => {
    localStorage.setItem('hevalo_locale', 'ku');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/today')) return jsonResponse(200, today([{ ...wonGame, word: card }]));
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);

    expect(await screen.findByText('work')).toBeInTheDocument();
    expect(document.querySelector('.wg-answer-meaning')).toHaveTextContent('work');
  });

  it('names a word that was not found, with no meaning nobody wrote and no Save without a dictionary entry', async () => {
    const miss = { guess: 'mal', letters: ['m', 'a', 'l'], feedback: ['gray', 'green', 'gray'] };
    const lostGame = { ...startedGame, status: 'lost', guesses: Array.from({ length: 6 }, () => miss), remainingAttempts: 0, target: 'kar', xpAwarded: 0 };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/today')) return jsonResponse(200, today([{ ...lostGame, word: { entryId: null, meanings: {}, saved: false } }]));
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);

    expect(await screen.findByText(/out of tries\. the word was kar\./i)).toBeInTheDocument();
    expect(document.querySelector('.wg-answer-word')).toHaveTextContent('kar');
    expect(document.querySelector('.wg-answer-meaning')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save to vocabulary' })).toBeNull();
  });

  it('says why a save did not land, under the button, and keeps the button to try again', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/wordle/games/w1/save') && init?.method === 'POST') return jsonResponse(404, { code: 'NOT_FOUND', message: 'no such game' });
        if (url.includes('/wordle/today')) return jsonResponse(200, today([{ ...wonGame, word: card }]));
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);

    await userEvent.click(await screen.findByRole('button', { name: 'Save to vocabulary' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/.+/);
    expect(screen.getByRole('button', { name: 'Save to vocabulary' })).toBeEnabled();
  });

  it('shows the game of the chip pressed last, even when the one before it answers after it', async () => {
    // Every difficulty has its own daily: a slow answer for Medium must not land under Hard.
    let answerMedium: (r: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/wordle/today')) return jsonResponse(200, today([], { unlimited: true, used: [], resetsInSec: 600 }));
        if (url.includes('/wordle/daily')) {
          const { difficulty } = JSON.parse(String(init?.body)) as { difficulty: string };
          if (difficulty === 'medium') return new Promise<Response>((resolve) => (answerMedium = resolve));
          return jsonResponse(200, { ...startedGame, id: 'w-hard', difficulty: 'hard', targetLength: 6 });
        }
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);

    await play();
    await userEvent.click(await screen.findByRole('tab', { name: 'Hard' }));
    answerMedium(jsonResponse(200, { ...startedGame, targetLength: 5 }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Play today’s word' })).toBeEnabled());
    await play();
    await waitFor(() => expect(screen.getAllByRole('group', { name: 'Guess 1' })[0]!.children).toHaveLength(6));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getAllByRole('group', { name: 'Guess 1' })[0]!.children).toHaveLength(6);
  });
});

/* One free Peyvok a day (shared daily-play.ts): opening and browsing never spend it, and once it is spent the page says so kindly. */
describe('Peyvok’s free game of the day', () => {
  const posted: string[] = [];
  afterEach(() => {
    posted.length = 0;
  });

  function serve(answer: { today?: unknown; start?: Response | (() => Response); me?: unknown }): void {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/wordle/today')) return jsonResponse(200, answer.today ?? {});
        if (init?.method === 'POST' && url.includes('/wordle/')) {
          posted.push(url.slice(url.indexOf('/wordle/')));
          const start = answer.start ?? jsonResponse(200, startedGame);
          return typeof start === 'function' ? start() : start;
        }
        if (url.includes('/me')) return jsonResponse(200, answer.me ?? { user: { id: 'me', username: 'ada', emailVerified: true } });
        return jsonResponse(200, {});
      }),
    );
  }

  it('says under Play that it uses the day’s free game, and starts nothing until it is pressed', async () => {
    serve({ today: today(), start: jsonResponse(200, { ...startedGame, mode: 'practice', difficulty: 'easy' }) });
    renderApp(<Wordle />, ['/app/games/peyvok']);
    expect(await screen.findByText('This uses today’s free game.')).toBeInTheDocument();
    expect(screen.getByText(/Guess the Kurdish word in six tries/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Easy' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Practice' }));
    expect(posted).toEqual([]);
    await play('Play a practice word');
    expect(await screen.findByRole('button', { name: 'k' })).toBeInTheDocument();
    expect(posted).toEqual(['/wordle/practice']);
  });

  it('says nothing of a free game to a member, who plays without a count', async () => {
    serve({ today: today([], { unlimited: true, used: [], resetsInSec: 600 }) });
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await screen.findByRole('button', { name: 'Play today’s word' });
    expect(screen.queryByText('This uses today’s free game.')).toBeNull();
  });

  it('goes back to today’s word begun earlier as it was, without asking for a game', async () => {
    const begun = { ...startedGame, guesses: [{ guess: 'mal', letters: ['m', 'a', 'l'], feedback: ['gray', 'green', 'gray'] }], remainingAttempts: 5 };
    serve({ today: today([begun], { unlimited: false, used: ['peyvok'], resetsInSec: 600 }) });
    renderApp(<Wordle />, ['/app/games/peyvok']);
    expect(await screen.findByRole('button', { name: 'k' })).toBeInTheDocument();
    expect(screen.getAllByRole('group', { name: /Guess/ }).length).toBeGreaterThan(0);
    expect(posted).toEqual([]);
  });

  it('says kindly when the free game is played and when the next comes, with the way back to the word and no Try again', async () => {
    const easyDaily = { ...wonGame, id: 'w-easy', difficulty: 'easy' };
    serve({ today: today([easyDaily], { unlimited: false, used: ['peyvok'], resetsInSec: 3 * 3600 + 20 * 60 }) });
    renderApp(<Wordle />, ['/app/games/peyvok']);
    expect(await screen.findByText('You’ve played today’s free game.')).toBeInTheDocument();
    expect(screen.getByText(/^One free round of each game a day\. New rounds in 3 hours/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Play today’s word' })).toBeNull();
    // Not a known adult: no way to Hevalo+.
    expect(screen.queryByRole('link', { name: 'Play on with Hevalo+' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'See today’s word' }));
    expect(await screen.findByText(/solved it/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Easy' })).toHaveAttribute('aria-selected', 'true');
    expect(posted).toEqual([]);
  });

  it('shows a known adult who is not a member the way past the count', async () => {
    serve({
      today: today([], { unlimited: false, used: ['peyvok'], resetsInSec: 600 }),
      me: { user: { id: 'me', username: 'ada', emailVerified: true, knownAdult: true } },
    });
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    renderApp(<Wordle />, ['/app/games/peyvok']);
    expect(await screen.findByRole('link', { name: 'Play on with Hevalo+' })).toHaveAttribute('href', '/app/plus');
  });

  it('turns a refusal for a free game played elsewhere into the same calm card', async () => {
    serve({
      today: today(),
      start: () => jsonResponse(429, { code: 'DAILY_PLAY_USED', message: 'played', details: { game: 'peyvok', retryAfterSec: 2 * 3600 } }),
    });
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();
    expect(await screen.findByText('You’ve played today’s free game.')).toBeInTheDocument();
    expect(screen.getByText(/New rounds in 2 hours/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
  });

  it('promises no more words to a free player once the day’s game is over, and offers practice to a member', async () => {
    serve({ today: today([wonGame], { unlimited: false, used: ['peyvok'], resetsInSec: 600 }) });
    const free = renderApp(<Wordle />, ['/app/games/peyvok']);
    expect(await screen.findByText('Come back tomorrow for a new word.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play a practice word' })).toBeNull();
    expect(screen.queryByText(/unlimited/i)).toBeNull();
    free.unmount();

    serve({ today: today([wonGame], { unlimited: true, used: [], resetsInSec: 600 }) });
    renderApp(<Wordle />, ['/app/games/peyvok']);
    expect(await screen.findByRole('button', { name: 'Play a practice word' })).toBeInTheDocument();
  });

  it('puts the keys away once the game is over, and keeps the rules a press away while playing', async () => {
    serve({ today: today(), start: jsonResponse(200, startedGame) });
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();
    expect(await screen.findByRole('button', { name: 'k' })).toBeInTheDocument();
    const rules = screen.getByRole('button', { name: 'Rules' });
    expect(rules).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(rules);
    expect(rules).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'Rules' })).toHaveTextContent(/six tries/);
  });

  it('takes the keys away when the word is found', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/games/w1/guesses')) return jsonResponse(200, wonGame);
        if (url.includes('/wordle/today')) return jsonResponse(200, today());
        if (url.includes('/wordle/daily')) return jsonResponse(200, startedGame);
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();
    for (const key of ['k', 'a', 'r', 'Enter']) await userEvent.click(await screen.findByRole('button', { name: key }));
    await screen.findByText(/solved it/i);
    expect(screen.queryByRole('button', { name: 'k' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Kurdish keyboard' })).toBeNull();
  });
});

/* A found word has its moment: the rating box and badges wait until its row has turned over and it has been seen. */
describe('Peyvok’s win moment', () => {
  it('tells the rating box only once the found row has turned and its moment has passed', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/wordle/games/w1/guesses')) return jsonResponse(200, wonGame);
        if (url.includes('/wordle/today')) return jsonResponse(200, today());
        if (url.includes('/wordle/daily')) return jsonResponse(200, startedGame);
        return jsonResponse(200, {});
      }),
    );
    const heard: GameFinished[] = [];
    const stop = onGameFinished((e) => heard.push(e));
    renderApp(<Wordle />, ['/app/games/peyvok']);
    await play();
    for (const key of ['k', 'a', 'r', 'Enter']) await userEvent.click(await screen.findByRole('button', { name: key }));
    expect(heard).toEqual([]);
    await screen.findByText(/solved it/i, undefined, { timeout: 3000 });
    expect(heard).toEqual([]);
    await waitFor(() => expect(heard).toEqual([{ game: 'wordle', gaveUp: false }]), { timeout: 4000 });
    stop();
    vi.unstubAllGlobals();
  });
});
