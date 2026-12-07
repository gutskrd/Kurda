// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
import { emptyPostDraft, postDraftStorageKey, type LetterDecor, type PostDraft } from '@kurda/shared';
import { memoryStore } from '../keyboard/deviceStore';
import { loadDraft, saveDraft } from './drafts';

const drawn: LetterDecor = {
  paper: { style: 'grid', tone: 'sky', ink: 'teal', font: 'hand' },
  strokes: [{ tool: 'crayon', color: 'sun', width: 14, points: [120, 300, 300, 340] }],
  notes: [{ text: 'Ha!', x: 400, y: 500, size: 'm', color: 'sea', turn: 3 }],
};

describe('a draft kept on the phone', () => {
  it('comes back with its paper, drawing and notes, and a drawing alone is worth keeping', async () => {
    const store = memoryStore();
    const draft: PostDraft = { ...emptyPostDraft(1), decor: drawn };
    await saveDraft('me', draft, store);
    expect(store.data.has(postDraftStorageKey('me'))).toBe(true);
    expect(await loadDraft('me', store)).toEqual(draft);
  });

  it('is not kept for a paper chosen with nothing written or drawn on it', async () => {
    const store = memoryStore();
    await saveDraft('me', { ...emptyPostDraft(1), decor: { paper: drawn.paper, strokes: [], notes: [] } }, store);
    expect(store.data.has(postDraftStorageKey('me'))).toBe(false);
    expect(await loadDraft('me', store)).toBeNull();
  });

  it('reads a draft from before posts had paper as plain', async () => {
    const store = memoryStore({ [postDraftStorageKey('me')]: JSON.stringify({ ...emptyPostDraft(1), body: 'Silav' }) });
    expect(await loadDraft('me', store)).toEqual({ ...emptyPostDraft(1), body: 'Silav', decor: null });
  });
});
