import { describe, expect, it, vi } from 'vitest';
import { NO_LAYERS, type RojItem } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { PictureUpload } from '../composer/upload';
import type { uploadFilm } from './film/uploadFilm';
import { nothingKept, shareRoj, type Kept, type RojDraft } from './share';

const VIEW = { uri: 'file:///view.jpg', contentType: 'image/jpeg', width: 1080, height: 1920 };
const FACE = { uri: 'file:///face.jpg', contentType: 'image/jpeg', width: 1080, height: 1920 };
const RUBIRU: RojDraft = { kind: 'rubiru', picture: VIEW, face: FACE, ground: 'meadow', card: null, layers: NO_LAYERS };
const WORDS: RojDraft = { kind: 'words', picture: null, face: null, ground: 'tea', card: null, layers: { ...NO_LAYERS, texts: [{ text: 'Roj baş', font: 'clean', ink: 'white', plate: false, x: 500, y: 500, size: 130, turn: 0 }] } };
const SINCE = Date.parse('2026-12-24T09:00:00Z');

const arrived = { id: 'r1', kind: 'rubiru' } as RojItem;
const good = (data: unknown) => ({ ok: true as const, data });
const bad = (code: string, status: number) => ({ ok: false as const, error: { kind: 'client', code, message: code, status } });
const LOST = { ok: false as const, error: { kind: 'network', message: 'lost' } };

function sharing(draft: RojDraft, kept: Kept, post: (path: string, body: unknown) => unknown, upload?: (uri: string) => PictureUpload, own: Partial<RojItem>[] = [], sendFilm?: typeof uploadFilm) {
  const client = { post: vi.fn(async (path: string, body: unknown) => post(path, body)), get: vi.fn(async () => good({ own, friends: [] })) };
  const sent = vi.fn(async (_client: unknown, { uri }: { uri: string }) => upload?.(uri) ?? ({ ok: true, mediaKey: `key:${uri}`, url: null, width: 1, height: 1, review: 'approved' } as unknown as PictureUpload));
  const run = () =>
    shareRoj({ client: client as unknown as ApiClient, draft, kept, since: SINCE, t: ((key: string) => key) as never, locale: 'en', onProgress: () => undefined, wanted: () => true, sendFilm, upload: sent as never });
  return { client, sent, run };
}
const allowed = (then: () => unknown) => (path: string) => (path === '/roj' ? then() : good({ allowed: true }));

describe('sharing a day', () => {
  it('sends both pictures, then the day with the large one first', async () => {
    const { client, sent, run } = sharing(RUBIRU, nothingKept(), allowed(() => good(arrived)));
    expect(await run()).toEqual({ ok: true, item: arrived });
    expect(sent).toHaveBeenCalledTimes(2);
    expect(client.post).toHaveBeenLastCalledWith('/roj', { kind: 'rubiru', pictureKey: 'key:file:///view.jpg', faceKey: 'key:file:///face.jpg', layers: NO_LAYERS });
  });

  it('says who it is for, and nothing of that for one made before it was asked', async () => {
    const who = { audience: 'everyone', answers: 'nobody' } as const;
    const asked = sharing({ ...WORDS, who }, nothingKept(), allowed(() => good(arrived)));
    await asked.run();
    expect(asked.client.post).toHaveBeenLastCalledWith('/roj', expect.objectContaining({ who }));
    const before = sharing(WORDS, nothingKept(), allowed(() => good(arrived)));
    await before.run();
    expect(before.client.post.mock.lastCall![1]).not.toHaveProperty('who');
  });

  it('sends a card as what was finished, never as a picture', async () => {
    const card: RojDraft = { ...WORDS, kind: 'card', card: { id: 'c1', card: { of: 'chapter', unit: 0, title: 'Silav', garden: null } }, ground: 'meadow', layers: NO_LAYERS };
    const { client, sent, run } = sharing(card, nothingKept(), allowed(() => good(arrived)));
    expect(await run()).toEqual({ ok: true, item: arrived });
    expect(sent).not.toHaveBeenCalled();
    expect(client.post).toHaveBeenLastCalledWith('/roj', { kind: 'card', card: { of: 'chapter', id: 'c1' }, layers: NO_LAYERS });
  });

  it('sends only the picture that is missing after a lost connection', async () => {
    const kept = nothingKept();
    const first = sharing(RUBIRU, kept, allowed(() => good(arrived)), (uri) =>
      uri === FACE.uri ? { ok: false, error: 'No connection', offline: true } : ({ ok: true, mediaKey: 'key:view', url: null, width: 1, height: 1, review: 'approved' } as unknown as PictureUpload),
    );
    expect(await first.run()).toEqual({ ok: false, error: 'No connection', offline: true });
    const second = sharing(RUBIRU, kept, allowed(() => good(arrived)));
    expect(await second.run()).toMatchObject({ ok: true });
    expect(second.sent.mock.calls.map(([, p]) => p.uri)).toEqual([FACE.uri]);
  });

  it('knows a day that arrived although its answer was lost, and never shares it twice', async () => {
    const kept = nothingKept();
    expect(await sharing(RUBIRU, kept, allowed(() => LOST)).run()).toMatchObject({ ok: false, offline: true });
    expect(await sharing(RUBIRU, kept, allowed(() => bad('MEDIA_IN_USE', 409))).run()).toEqual({ ok: true, item: null });
  });

  it('looks whether words already stand in the day before it sends them again', async () => {
    const kept = nothingKept();
    expect(await sharing(WORDS, kept, allowed(() => LOST)).run()).toMatchObject({ ok: false, offline: true });
    const there = [{ kind: 'words' as const, createdAt: new Date(SINCE + 1000).toISOString(), layers: WORDS.layers }];
    const again = sharing(WORDS, kept, allowed(() => good(arrived)), undefined, there);
    expect(await again.run()).toEqual({ ok: true, item: null });
    expect(again.client.post).not.toHaveBeenCalled();
    // The same words from an earlier day are another one.
    const older = sharing(WORDS, kept, allowed(() => good(arrived)), undefined, [{ ...there[0]!, createdAt: '2026-12-23T20:00:00Z' }]);
    expect(await older.run()).toEqual({ ok: true, item: arrived });
  });

  it('sends the pictures afresh when the server can no longer use them', async () => {
    const kept = nothingKept();
    expect(await sharing(RUBIRU, kept, allowed(() => bad('INVALID_MEDIA', 422))).run()).toMatchObject({ ok: false, offline: false });
    expect(kept.keys.size).toBe(0);
  });

  describe('a video', () => {
    const FILM: RojDraft = { kind: 'video', picture: null, face: null, film: { uri: 'file:///clip.mp4', ms: 6000 }, ground: 'tea', card: null, layers: NO_LAYERS };
    const up = () => vi.fn(async () => ({ ok: true as const, id: 'v1' }));

    it('goes up as itself, with nothing asked of the day’s picture checks', async () => {
      const film = up();
      const { client, sent, run } = sharing(FILM, nothingKept(), () => good({ id: 'r1', kind: 'video', making: true }), undefined, [], film);
      expect(await run()).toMatchObject({ ok: true, item: { making: true } });
      expect(film).toHaveBeenCalledWith(client, 'file:///clip.mp4', expect.any(Function), expect.any(Function));
      expect(sent).not.toHaveBeenCalled();
      expect(client.post.mock.calls).toEqual([['/roj', { kind: 'video', videoId: 'v1', layers: NO_LAYERS }]]);
    });

    it('is up already when only the answer was lost, and is shared once', async () => {
      const kept = nothingKept();
      expect(await sharing(FILM, kept, () => LOST, undefined, [], up()).run()).toMatchObject({ ok: false, offline: true });
      const film = up();
      expect(await sharing(FILM, kept, () => bad('VIDEO_SHARED', 409), undefined, [], film).run()).toEqual({ ok: true, item: null });
      expect(film).not.toHaveBeenCalled();
    });

    it('goes up afresh once the server no longer has it', async () => {
      const kept = nothingKept();
      expect(await sharing(FILM, kept, () => bad('VIDEO_NOT_FOUND', 404), undefined, [], up()).run()).toMatchObject({ ok: false, offline: false });
      const film = up();
      expect(await sharing(FILM, kept, () => good(arrived), undefined, [], film).run()).toMatchObject({ ok: true });
      expect(film).toHaveBeenCalledTimes(1);
    });
  });
});
