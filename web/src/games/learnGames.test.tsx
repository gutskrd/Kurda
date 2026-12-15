import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LAST_LETTER_LEARN_ENTRY } from '@kurda/shared';
import { Games } from '../pages/Games';
import { forgetLastLetterAvailability } from '../lastletter/availability';
import { jsonResponse, renderApp } from '../test/utils';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** A signed-in learner and what can be played in Kurmancî: `games` by id, and Tîpa Dawî's own availability. */
function server(games: Record<string, boolean>, chain = false): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'ada', displayName: 'Ada', email: 'ada@example.com', emailVerified: true } });
      if (url.includes('/games/availability'))
        return jsonResponse(200, {
          dialect: 'kmr',
          games: Object.entries(games).map(([id, available]) => ({ id, available, difficulties: available ? ['beginner'] : [], levels: {}, levelled: true, minimum: 6 })),
        });
      if (url.includes('/mp/last-letter/availability')) return jsonResponse(200, { dialects: [{ dialect: 'kmr', group: chain, solo: false }] });
      return jsonResponse(200, {});
    }),
  );
}

/** Turns the ring to the game named, from the row of covers under it, once the game is on the ring; its stamp in front. */
async function bringRound(name: string): Promise<HTMLElement> {
  const pick = await screen.findByRole('button', { name: new RegExp(`: ${name.replace(/[?]/g, '\\?')}$`) });
  await userEvent.click(pick);
  await screen.findByRole('heading', { name, level: 3 });
  return document.querySelector<HTMLElement>('.gp-ring-card.is-front')!;
}

/** Whether a game is a stamp on the ring, shown or not. */
const onRing = (name: string): boolean => [...document.querySelectorAll('.gp-ring-card h3')].some((h) => h.textContent === name);

describe('Learn’s games list', () => {
  it('adds a learning game as a stamp like the others once it can be played, one press to open', async () => {
    server({ 'memory-thief': true });
    renderApp(<Games />, ['/app/games']);
    const stamp = await bringRound('Dizê Bîrê');
    // Who it is played with and what it is, on its back.
    expect(within(stamp).getByText('On your own')).toBeInTheDocument();
    // One way in, under the ring.
    expect(await screen.findByRole('link', { name: 'Dizê Bîrê, Play' })).toHaveAttribute('href', '/app/games/memory-thief');
    // the games that were there are all still there
    expect(onRing('Peyvok')).toBe(true);
  });

  it('names it under the ring as coming soon, with no way in, while there is not enough approved content in the learner’s Kurdish', async () => {
    server({ 'memory-thief': false });
    renderApp(<Games />, ['/app/games']);
    // once the count has come back, and said no
    const soon = await screen.findByRole('region', { name: 'Coming soon' });
    const card = within(soon).getByRole('heading', { name: 'Dizê Bîrê' }).closest('article')!;
    expect(card).toHaveClass('is-soon');
    expect(within(soon).queryByRole('link')).toBeNull();
    // and it is not a stamp on the ring
    expect(onRing('Dizê Bîrê')).toBe(false);
    expect(onRing('Peyvok')).toBe(true);
  });

  it('lists Tîpa Dawî where its dictionary can check words in the learner’s Kurdish, and only there', async () => {
    forgetLastLetterAvailability();
    server({ 'memory-thief': true }, true);
    renderApp(<Games />, ['/app/games']);
    const stamp = await bringRound('Tîpa Dawî');
    // against Hevalo or with friends, on the one page: one way in
    expect(within(stamp).getByText('On your own · With friends')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('link', { name: 'Tîpa Dawî, Play' })).toHaveAttribute('href', LAST_LETTER_LEARN_ENTRY.path));
    cleanup();
    forgetLastLetterAvailability();
    server({ 'memory-thief': true }, false);
    renderApp(<Games />, ['/app/games']);
    await bringRound('Dizê Bîrê');
    // still named, as coming soon, after the games that can be played
    const soon = screen.getByRole('region', { name: 'Coming soon' });
    expect(within(soon).getByRole('heading', { name: 'Tîpa Dawî' })).toBeInTheDocument();
    expect(within(soon).queryByRole('link')).toBeNull();
  });

  /* Build a Sentence and Hear It, Find It are lesson practice exercises, so the games list ignores their availability. */
  it('never lists the lessons’ two exercises among the games, even when they can be done', async () => {
    server({ 'memory-thief': true, 'build-sentence': true, 'hear-it': true });
    renderApp(<Games />, ['/app/games']);
    await bringRound('Dizê Bîrê');
    expect(onRing('Build a Sentence')).toBe(false);
    expect(onRing('Hear It, Find It')).toBe(false);
  });

  // Ez kî me? is never played alone, so like Xapînok it has one way in and its stamp says it is a game for friends.
  it('lists Ez kî me? as a game for friends with one way in, as Xapînok is', async () => {
    server({ 'memory-thief': true, impostor: true, 'who-am-i': true });
    renderApp(<Games />, ['/app/games']);
    for (const [name, href] of [
      ['Ez kî me?', '/app/games/who-am-i'],
      ['Xapînok', '/app/games/impostor'],
    ] as const) {
      const stamp = await bringRound(name);
      expect(within(stamp).getByText('With friends')).toBeInTheDocument();
      expect(within(stamp).queryByText(/On your own/)).toBeNull();
      await waitFor(() => expect(document.querySelectorAll('.gp-ways a')).toHaveLength(1));
      expect(screen.getByRole('link', { name: `${name}, Play` })).toHaveAttribute('href', href);
    }
    // and a game played alone says so instead
    expect(within(await bringRound('Dizê Bîrê')).getByText('On your own')).toBeInTheDocument();
  });

  // an old answer, or a server a version behind, may still name the games that are gone
  it('draws no stamp for a game that is no longer part of Hevalo, whatever the server says', async () => {
    server({ 'memory-thief': true, 'dont-say': true, bluff: true, kingdom: true, 'what-would-you-say': true });
    renderApp(<Games />, ['/app/games']);
    await bringRound('Dizê Bîrê');
    const names = [...document.querySelectorAll('.gp-ring-card h3')].map((h) => h.textContent ?? '');
    for (const gone of [/Don’t Say/, /Bluff/, /Village/, /Would You Say/]) expect(names.some((n) => gone.test(n))).toBe(false);
    expect(document.querySelector('a[href="/app/games/what-would-you-say"]')).toBeNull();
  });
});
