import { describe, expect, it } from 'vitest';
import { gameRef, previewText, stickerRef, stickerWords, type KindColumns } from './kinds.js';

const row = (over: Partial<KindColumns>): KindColumns => ({
  kind: 'text',
  gift_batch_id: null,
  game: null,
  game_lobby_id: null,
  sticker: null,
  ...over,
});

describe('message kinds', () => {
  it('reads a game card’s game and lobby', () => {
    const lobbyId = '6f1c1a9e-8d7b-4e43-9a55-2f3c1d0b7e21';
    expect(gameRef(row({ kind: 'game', game: 'stories', game_lobby_id: lobbyId }))).toEqual({ game: 'stories', lobbyId });
  });

  it('passes on no game for anything that is not a card of a game the apps know', () => {
    expect(gameRef(row({ kind: 'text', game: 'stories', game_lobby_id: 'x' }))).toBeNull();
    expect(gameRef(row({ kind: 'game', game: 'ranked-quiz', game_lobby_id: 'x' }))).toBeNull();
    expect(gameRef(row({ kind: 'game', game: 'wordle-battle', game_lobby_id: null }))).toBeNull();
  });

  it('reads a sticker until a moderator’s words stand in its place, and only one the apps know', () => {
    expect(stickerRef({ ...row({ kind: 'sticker', sticker: 'tea' }), body: null })).toBe('tea');
    expect(stickerRef({ ...row({ kind: 'sticker', sticker: 'tea' }), body: 'Removed by Hevalo' })).toBeNull();
    expect(stickerRef({ ...row({ kind: 'sticker', sticker: 'a-later-one' }), body: null })).toBeNull();
    expect(stickerRef({ ...row({ kind: 'text', sticker: 'tea' }), body: null })).toBeNull();
    expect(stickerWords('tea')).toBe('Sticker: A glass of tea');
    expect(stickerWords(null)).toBeNull();
  });

  it('previews text as itself and what has no words as a line an app can print', () => {
    expect(previewText('text', 'Silav!')).toBe('Silav!');
    expect(previewText('sticker', null)).toBe('Sticker');
    expect(previewText('sticker', 'Removed by Hevalo')).toBe('Removed by Hevalo');
    expect(previewText('gift', null)).toBe('🎁 Gift');
    expect(previewText('game', null)).toBe('🎮 Game invite');
    // never null, whatever is stored
    expect(previewText('text', null)).toBe('');
  });
});
