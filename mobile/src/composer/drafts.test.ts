// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
import { DEFAULT_PAPER, emptyPostDraft, postDraftStorageKey, type LetterDecor, type PaperSticker, type PostDraft } from '@kurda/shared';
import { memoryStore } from '../keyboard/deviceStore';
import { forgetDraft, loadDraft, saveDraft } from './drafts';

const drawn: LetterDecor = {
  paper: { style: 'grid', tone: 'sky', ink: 'teal', font: 'hand' },
  strokes: [{ tool: 'crayon', color: 'sun', width: 14, points: [120, 300, 300, 340] }],
  notes: [{ text: 'Ha!', x: 400, y: 500, size: 'm', color: 'sea', turn: 3 }],
};

const heart: PaperSticker = { kind: 'heart', x: 400, y: 300, size: 170, turn: 5 };

describe('a draft kept on the phone', () => {
  it('comes back with its paper, drawing and notes, and a drawing alone is worth keeping', async () => {
    const store = memoryStore();
    const draft: PostDraft = { ...emptyPostDraft(1), decor: drawn };
    await saveDraft('me', draft, store);
    expect(store.data.has(postDraftStorageKey('me'))).toBe(true);
    expect(await loadDraft('me', store)).toEqual(draft);
  });

  it('goes with a closed account', async () => {
    const store = memoryStore();
    await saveDraft('me', { ...emptyPostDraft(1), body: 'Silav' }, store);
    await forgetDraft('me', store);
    expect(store.data.has(postDraftStorageKey('me'))).toBe(false);
  });

  it('is not kept for a paper chosen with nothing written or drawn on it', async () => {
    const store = memoryStore();
    await saveDraft('me', { ...emptyPostDraft(1), decor: { paper: drawn.paper, strokes: [], notes: [] } }, store);
    expect(store.data.has(postDraftStorageKey('me'))).toBe(false);
    expect(await loadDraft('me', store)).toBeNull();
  });

  it('keeps a draft that holds only stickers, and brings them back', async () => {
    const store = memoryStore();
    const draft: PostDraft = { ...emptyPostDraft(1), decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [heart] } };
    await saveDraft('me', draft, store);
    expect(await loadDraft('me', store)).toEqual(draft);
  });

  it('lets a sticker go with a picture that cannot come back, and moves those on the pictures after it up a place', async () => {
    const picture = (key: string | null, uri: string | null) => ({ mediaKey: key, localUri: uri, altText: '' });
    const kept = {
      ...emptyPostDraft(1),
      pictures: [picture('k/a', null), picture(null, null), picture(null, 'file:///c.jpg')],
      decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [heart, { ...heart, on: 0 }, { ...heart, on: 1 }, { ...heart, kind: 'moon', on: 2 }] },
    };
    const store = memoryStore({ [postDraftStorageKey('me')]: JSON.stringify(kept) });
    const back = await loadDraft('me', store);
    expect(back?.pictures.map((p) => p.mediaKey ?? p.localUri)).toEqual(['k/a', 'file:///c.jpg']);
    expect(back?.decor?.stickers).toEqual([heart, { ...heart, on: 0 }, { ...heart, kind: 'moon', on: 1 }]);
  });

  it('reads a draft from before posts had paper as plain', async () => {
    const store = memoryStore({ [postDraftStorageKey('me')]: JSON.stringify({ ...emptyPostDraft(1), body: 'Silav' }) });
    expect(await loadDraft('me', store)).toEqual({ ...emptyPostDraft(1), body: 'Silav', decor: null });
  });
});
