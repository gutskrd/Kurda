// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminGameContent, GameContentReadiness } from '@kurda/shared';
import { fakeApi, json, on } from '../test/fetch';
import { button, choose, click, render, settle, text, type } from '../test/dom';
import { withKit } from '../test/render';
import { GameContent } from './GameContent';

/**
 * The Game content page: the list and its filters, the importers, the readiness view, and one row's editor with its
 * live checks (Kurdish in the other variety's script refused before a save), review panel and publishing only what was
 * approved. A retired game's kind (What Would You Say?) can be neither imported nor written.
 */

const ID = '7d1f0f6a-3b9a-4c55-8f0b-0c3c0bde0001';

// stand-in Kurdish for the fixtures, never shown to a learner.
function row(over: Partial<AdminGameContent> = {}): AdminGameContent {
  return {
    id: ID,
    kind: 'sentence',
    game: 'build-sentence',
    dialect: 'kmr',
    level: 1,
    payload: { ku: 'Ev mala me ye.', meanings: { en: 'This is our house.' }, orders: [], glosses: [] },
    headline: 'Ev mala me ye.',
    status: 'draft',
    reviewStatus: 'unreviewed',
    reviewedBy: null,
    reviewedAt: null,
    reviewNote: null,
    source: 'admin',
    origin: 'lesson:00000000-0000-4000-8000-000000000009',
    lockVersion: 3,
    publishedAt: null,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-02T10:00:00.000Z',
    issues: [],
    ...over,
  };
}

const readiness: GameContentReadiness = {
  availability: (['kmr', 'ckb'] as const).map((dialect) => ({
    dialect,
    games: [
      { id: 'build-sentence', levels: { 1: dialect === 'kmr' ? 40 : 0, 2: 3, 3: 0, 4: 0, 5: 0 }, levelled: true, minimum: 30, difficulties: dialect === 'kmr' ? ['beginner'] : [], available: dialect === 'kmr' },
    ],
  })),
  counts: [{ kind: 'sentence', dialect: 'kmr', status: 'draft', reviewStatus: 'unreviewed', n: 12 }],
};

let unmount: (() => void) | null = null;

beforeEach(() => {
  location.hash = '#/game-content';
});
afterEach(() => {
  unmount?.();
  unmount = null;
  vi.unstubAllGlobals();
});

async function open(hash: string): Promise<HTMLElement> {
  location.hash = hash;
  const page = await render(withKit(<GameContent />));
  unmount = page.unmount;
  return page.container;
}

describe('the list', () => {
  it('lists every row with its kind, variety and standing, and filters by game', async () => {
    const api = fakeApi(on('GET', /^\/admin\/game-content\?/, json({ rows: [row()], total: 1 })));
    const page = await open('#/game-content');
    expect(text(page)).toContain('Ev mala me ye.');
    expect(text(page)).toContain('Build a Sentence');
    expect(text(page)).toContain('Draft');
    expect(page.querySelector('a[href="#/game-content/' + ID + '"]')?.getAttribute('lang')).toBe('ku');
    const game = page.querySelector<HTMLSelectElement>('select[aria-label="Game"]')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    setter.call(game, 'build-sentence');
    game.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(api.calls.at(-1)!.path).toContain('game=build-sentence');
  });

  it('says of a starter row nobody has read that nobody has read it, not that it was approved', async () => {
    const starter = row({ status: 'published', reviewStatus: 'approved', reviewedBy: null, reviewedAt: '2026-11-12T09:00:00.000Z', source: 'starter' });
    const read = row({ id: '00000000-0000-4000-8000-0000000000aa', status: 'published', reviewStatus: 'approved', reviewedBy: { id: 'u1', username: 'ada' }, source: 'starter', headline: 'Nan heye.' });
    fakeApi(on('GET', /^\/admin\/game-content\?/, json({ rows: [starter, read], total: 2 })));
    const page = await open('#/game-content');
    const rows = [...page.querySelectorAll('tbody tr')].map((tr) => text(tr as HTMLElement));
    expect(rows[0]).toContain('Not read by a person yet');
    expect(rows[0]).not.toContain('Approved');
    expect(rows[1]).toContain('Approved');
    expect(rows[1]).not.toContain('Not read by a person yet');
  });

  it('imports drafts from published lessons, and says how many were new', async () => {
    const api = fakeApi(
      on('GET', /^\/admin\/game-content\?/, json({ rows: [], total: 0 })),
      on('POST', '/admin/game-content/import', json({ created: 44, skipped: 2 })),
    );
    const page = await open('#/game-content');
    await click(button(page, 'Sentences from lessons (Kurmancî)'));
    expect(api.calls.find((c) => c.method === 'POST')!.body).toEqual({ from: 'lessons', dialect: 'kmr' });
    expect(text(document.body)).toContain('Imported 44 new drafts from published lessons (Kurmancî); 2 were already here.');
  });

  it('shows each game’s readiness per variety', async () => {
    fakeApi(on('GET', '/admin/game-content/readiness', json(readiness)));
    const page = await open('#/game-content/readiness');
    const tables = page.querySelectorAll('table.gc-ready');
    expect(tables).toHaveLength(2);
    expect(text(tables[0]!)).toContain('beginner');
    expect(text(tables[1]!)).toContain('Not yet');
    expect(text(tables[0]!)).toContain('12');
  });
});

describe('one row', () => {
  it('refuses Kurdish in the other variety’s script before a save is tried', async () => {
    const api = fakeApi();
    const page = await open('#/game-content/new?kind=sentence');
    expect(text(page)).toContain('write the Kurdish here');
    await type(page.querySelector('.gc-meanings :is(input, textarea)'), 'This is our house.');
    await type(page.querySelector(':is(input, textarea)[lang="ku"]'), 'ئەمە ماڵی ئێمەیە');
    expect(text(page)).toContain('write this in Kurmancî’s Latin letters only');
    expect((button(page, 'Save draft') as HTMLButtonElement).disabled).toBe(true);
    await type(page.querySelector(':is(input, textarea)[lang="ku"]'), 'Ev mala me ye.');
    expect(text(page)).toContain('Ready to save.');
    expect(api.calls).toHaveLength(0);
  });

  it('publishes only once a reviewer has approved it', async () => {
    let current = row();
    const api = fakeApi(
      on('GET', `/admin/game-content/${ID}`, () => json(current)),
      on('POST', `/admin/game-content/${ID}/review`, () => {
        current = row({ reviewStatus: 'approved', reviewedBy: { id: 'u1', username: 'dilan' }, reviewedAt: '2026-11-03T10:00:00.000Z', lockVersion: 4 });
        return json(current);
      }),
      on('POST', `/admin/game-content/${ID}/publish`, () => {
        current = row({ ...current, status: 'published', lockVersion: 5 });
        return json(current);
      }),
    );
    const page = await open(`#/game-content/${ID}`);
    expect(text(page)).toContain('Imported from lesson');
    expect((button(page, 'Publish') as HTMLButtonElement).disabled).toBe(true);
    await click(button(page, 'Approve'));
    expect(api.calls.find((c) => c.path.endsWith('/review'))!.body).toEqual({ approved: true, note: null, lockVersion: 3 });
    expect(text(page)).toContain('Approved by');
    await click(button(page, 'Publish'));
    expect(api.calls.find((c) => c.path.endsWith('/publish'))!.body).toEqual({ lockVersion: 4 });
    expect(text(page)).toContain('Published: unpublish it to edit it.');
    expect(text(page)).toContain('Unpublish it first to withdraw its approval.');
  });

  it('shows what players reported about a live card, and clears it when the card is right', async () => {
    const reports = 'Players flagged an answer as wrong: at-home ×2 (should be yes ×2).';
    let current = row({ kind: 'identity', status: 'published', reviewStatus: 'approved', reviewNote: `${reports}\nchecked the plural`, lockVersion: 6 });
    const api = fakeApi(
      on('GET', `/admin/game-content/${ID}`, () => json(current)),
      on('GET', /^\/admin\/game-content\?/, () => json({ rows: [current], total: 1 })),
      on('POST', `/admin/game-content/${ID}/clear-reports`, () => {
        current = row({ ...current, reviewNote: 'checked the plural', lockVersion: 7 });
        return json(current);
      }),
    );
    const list = await open('#/game-content');
    expect(text(list.querySelector('tbody') as HTMLElement)).toContain('Reported by players');
    await choose(list.querySelector('select[aria-label="Review"]'), 'reported');
    expect(api.calls.at(-1)!.path).toContain('review=reported');
    unmount?.();
    const page = await open(`#/game-content/${ID}`);
    expect(text(page)).toContain(reports);
    expect(text(page.querySelector('.st-review-note') as HTMLElement)).toBe('checked the plural');
    await click(button(page, 'Clear the reports'));
    expect(api.calls.find((c) => c.path.endsWith('/clear-reports'))!.body).toEqual({ lockVersion: 6 });
    expect(text(page)).not.toContain('Players flagged');
    expect(text(page)).toContain('checked the plural');
  });

  it('says that saved changes need approving again', async () => {
    fakeApi(on('GET', `/admin/game-content/${ID}`, json(row({ reviewStatus: 'approved' }))));
    const page = await open(`#/game-content/${ID}`);
    await type(page.querySelector(':is(input, textarea)[lang="ku"]'), 'Ev mala min e.');
    expect(text(page)).toContain('once saved, it needs approving again');
  });
});

describe('the party games’ cards', () => {
  // stand-in Kurdish for the fixtures, never shown to a learner.
  const vocabulary = {
    words: [
      { key: 'w:kmr:1', ku: 'pisîk', meanings: { en: 'cat', de: 'Katze' } },
      { key: 'w:kmr:2', ku: 'mişk', meanings: { en: 'mouse' } },
      { key: 'w:kmr:3', ku: 'şîr', meanings: { en: 'milk' } },
      { key: 'w:kmr:4', ku: 'nerm', meanings: { en: 'soft' } },
    ],
    total: 4,
  };
  const category = row({
    id: '7d1f0f6a-3b9a-4c55-8f0b-0c3c0bde0002',
    kind: 'word_category',
    game: 'impostor',
    payload: { slug: 'animals', ku: 'heywan', meanings: { en: 'animal' } },
    headline: 'heywan',
    source: 'starter',
  });

  it('makes a word card by picking its word from published vocabulary and its category from the list', async () => {
    const api = fakeApi(
      on('GET', /^\/admin\/game-content\/vocabulary\?/, json(vocabulary)),
      on('GET', /kind=word_category/, json({ rows: [category], total: 1 })),
      on('POST', '/admin/game-content', (call) => json(row({ kind: 'word_card', game: 'impostor', payload: call.body as never, headline: 'pisîk' }), 201)),
    );
    const page = await open('#/game-content/new?kind=word_card');
    await click(button(page, /^pisîk/));
    expect(page.querySelector('.gc-picked [lang="ku"]')?.textContent).toBe('pisîk');
    expect((page.querySelector('.gc-meanings :is(input, textarea)') as HTMLInputElement).value).toBe('cat');
    await choose(page.querySelector('select[aria-label="Category"]'), 'animals');
    expect(text(page)).toContain('The impostor is shown: heywan (animal)');
    expect(text(page)).toContain('Ready to save.');
    await click(button(page, 'Save draft'));
    const created = api.calls.find((c) => c.method === 'POST' && c.path === '/admin/game-content')!;
    expect(created.body).toMatchObject({
      kind: 'word_card',
      dialect: 'kmr',
      payload: { word: 'pisîk', meanings: { en: 'cat', de: 'Katze' }, category: 'animals', hint: { ku: 'heywan', meanings: { en: 'animal' } }, forms: [] },
    });
    // No Kurdish was typed: every Kurdish field is a picked word.
    expect(page.querySelector(':is(input, textarea)[lang="ku"]')).toBeNull();
  });

  it('imports Impostor’s starter word cards as drafts from published vocabulary', async () => {
    const api = fakeApi(
      on('GET', /^\/admin\/game-content\?/, json({ rows: [], total: 0 })),
      on('POST', '/admin/game-content/import', json({ created: 9, skipped: 0 })),
    );
    const page = await open('#/game-content');
    await click(button(page, 'Starter word cards from vocabulary (Kurmancî)'));
    expect(api.calls.find((c) => c.method === 'POST')!.body).toEqual({ from: 'vocabulary', dialect: 'kmr' });
    expect(text(document.body)).toContain('Imported 9 new drafts from published vocabulary (Kurmancî)');
  });
});

describe('scenes of a game that is no longer part of Hevalo', () => {
  it('are not imported from conversations any more, and the other importers are still offered', async () => {
    fakeApi(on('GET', /^\/admin\/game-content\?/, json({ rows: [], total: 0 })));
    const page = await open('#/game-content');
    expect(button(page, 'Sentences from lessons (Kurmancî)')).not.toBeNull();
    expect(button(page, 'Passages from stories (Kurmancî)')).not.toBeNull();
    expect(button(page, /^Scenes from conversations/)).toBeNull();
    expect(text(page)).not.toContain('What Would You Say?');
    // Neither the kind nor the game is offered for a new row or as a filter.
    for (const option of page.querySelectorAll('option')) expect(option.textContent).not.toMatch(/Scenario|What Would You Say/);
  });

  it('cannot be started by a link to a new row of the kind: the editor opens on a sentence instead', async () => {
    fakeApi();
    const page = await open('#/game-content/new?kind=scenario');
    expect(text(page)).not.toContain('The situation');
    expect((page.querySelector('select') as HTMLSelectElement).value).toBe('sentence');
  });

  // The server lists and opens no such row; one that reached the page all the same (a server a version behind) must not break it.
  it('do not break the page if the server still hands one over: the list names it as stored, and it is not opened', async () => {
    const payload = { situation: { en: 'Hamo says this to you.' } };
    const scene = { ...row(), kind: 'scenario', game: 'what-would-you-say', headline: 'Tu çend salî yî?', payload } as unknown as AdminGameContent;
    fakeApi(on('GET', /^\/admin\/game-content\?/, json({ rows: [scene], total: 1 })), on('GET', `/admin/game-content/${ID}`, json(scene)));
    const list = await open('#/game-content');
    expect(text(list.querySelector('table'))).toContain('Tu çend salî yî?');
    expect(text(list.querySelector('table'))).toContain('scenario');
    unmount?.();
    const page = await open(`#/game-content/${ID}`);
    expect(text(page)).toContain('written for a game that is no longer part of Hevalo');
    expect(page.querySelector('input, textarea, select')).toBeNull();
  });
});
