import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
import { ROJ_VIDEO_MAX_BYTES } from '@kurda/shared';
import type { ApiClient } from '../../api/client';
import { typeOfFilm, uploadFilm, type FilmDeps } from './uploadFilm';

const t = ((key: string) => key) as never;
const PLACE = { ok: true, data: { id: 'v1', upload: { url: 'https://store/put', headers: { 'content-type': 'video/mp4' } } } };

function kit(over: Partial<FilmDeps> = {}, answer: unknown = PLACE) {
  const post = vi.fn(async () => answer);
  const client = { post, getAccessToken: async () => 'token', baseUrl: 'https://api' } as unknown as ApiClient;
  const deps: FilmDeps = { put: vi.fn(async () => ({ status: 200 })), bytesOf: async () => 4_000_000, ...over };
  return { post, deps, send: (uri = 'file:///clip.mp4') => uploadFilm(client, uri, t, () => undefined, deps) };
}

describe('a video on its way up', () => {
  it('goes straight to the place the server names', async () => {
    const { post, deps, send } = kit();
    expect(await send()).toEqual({ ok: true, id: 'v1' });
    expect(post).toHaveBeenCalledWith('/roj/videos', { type: 'video/mp4', bytes: 4_000_000 });
    expect(deps.put).toHaveBeenCalledTimes(1);
    expect(deps.put).toHaveBeenCalledWith('https://store/put', 'file:///clip.mp4', { 'content-type': 'video/mp4' }, expect.any(Function));
  });

  it('goes by way of the server where that place cannot be reached', async () => {
    const put = vi.fn(async (url: string) => {
      if (url.startsWith('https://store')) throw new Error('blocked');
      return { status: 200 };
    });
    const { send } = kit({ put });
    expect(await send('file:///clip.MOV')).toEqual({ ok: true, id: 'v1' });
    expect(put).toHaveBeenLastCalledWith('https://api/roj/videos/v1', 'file:///clip.MOV', { authorization: 'Bearer token', 'content-type': 'video/quicktime' }, expect.any(Function));
  });

  it('waits for the internet when neither way is open', async () => {
    const { send } = kit({ put: vi.fn(async () => Promise.reject(new Error('offline'))) });
    expect(await send()).toEqual({ ok: false, error: 'error.offline', offline: true });
  });

  it('asks the server nothing for a file that is gone or too large', async () => {
    for (const bytes of [0, ROJ_VIDEO_MAX_BYTES + 1]) {
      const { post, send } = kit({ bytesOf: async () => bytes });
      expect(await send()).toEqual({ ok: false, error: 'roj.film.unusable' });
      expect(post).not.toHaveBeenCalled();
    }
  });

  it('says why the server names no place', async () => {
    const { send } = kit({}, { ok: false, error: { kind: 'client', status: 403, code: 'VIDEOS_FOR_MEMBERS', message: 'members' } });
    expect(await send()).toMatchObject({ ok: false, error: 'roj.film.closed', offline: false });
  });

  it('knows an iPhone’s recording by its name', () => {
    expect([typeOfFilm('a.mov'), typeOfFilm('a.mp4'), typeOfFilm('blob:x')]).toEqual(['video/quicktime', 'video/mp4', 'video/mp4']);
  });
});
