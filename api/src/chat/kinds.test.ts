import { describe, expect, it } from 'vitest';
import { gameRef, previewText, stickerRef, stickerWords, voiceRef, wordless, type KindColumns } from './kinds.js';

const row = (over: Partial<KindColumns>): KindColumns => ({
  kind: 'text',
  gift_batch_id: null,
  game: null,
  game_lobby_id: null,
  sticker: null,
  voice_ms: null,
  voice_bars: null,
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

  it('draws a voice message until a moderator’s words stand in its place, and says when its days are over', () => {
    const said = { ...row({ kind: 'voice', voice_ms: 12_400, voice_bars: '0123' }), body: null, created_at: new Date() };
    expect(voiceRef(said)).toEqual({ ms: 12_400, bars: '0123' });
    expect(voiceRef({ ...said, body: 'Removed by Hevalo' })).toBeNull();
    expect(voiceRef({ ...said, created_at: new Date(Date.now() - 91 * 86_400_000) })).toEqual({ ms: 12_400, bars: '0123', gone: true });
    expect(wordless(said)).toBe('Voice message, 0:12');
    expect(previewText('voice', null)).toBe('Voice message');
    expect(previewText('voice', 'Removed by Hevalo')).toBe('Removed by Hevalo');
  });

  it('reads a sticker until a moderator’s words stand in its place, and only one the apps know', () => {
    expect(stickerRef({ ...row({ kind: 'sticker', sticker: 'tea' }), body: null })).toBe('tea');
    expect(stickerRef({ ...row({ kind: 'sticker', sticker: 'tea' }), body: 'Removed by Hevalo' })).toBeNull();
    expect(stickerRef({ ...row({ kind: 'sticker', sticker: 'a-later-one' }), body: null })).toBeNull();
    expect(stickerRef({ ...row({ kind: 'text', sticker: 'tea' }), body: null })).toBeNull();
    expect(stickerWords('tea')).toBe('Sticker: Glass of tea');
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
