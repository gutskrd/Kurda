/**
 * The raw uploads that bypass the API client (photoUpload.ts, library/voiceUpload.ts): an expired session is renewed
 * through the client and the bytes sent once more, as for the composer's pictures.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const uploadAsync = vi.fn();
vi.mock('expo-file-system/legacy', () => ({ uploadAsync: (...args: unknown[]) => uploadAsync(...args), FileSystemUploadType: { BINARY_CONTENT: 0 } }));

vi.mock('../composer/readyToSend', () => ({
  LONGEST_FACE: 1024,
  readyToSend: async (photo: { width?: number }, longest: number) => ((photo.width ?? 0) > longest ? { ...photo, uri: 'file:///small.jpg', contentType: 'image/jpeg' } : photo),
}));

import type { ApiClient } from '../api/client';
import { uploadVoiceNote } from '../library/voiceUpload';
import { uploadGroupPhoto, uploadProfilePhoto } from './photoUpload';

const t = (key: string) => key;

/** A client whose token is renewed by any request through it, as the real one renews an expired one. */
function client() {
  let token = 'old';
  const get = vi.fn(async () => {
    token = 'new';
    return { ok: true, data: {} };
  });
  return { client: { baseUrl: 'https://api.test', getAccessToken: async () => token, get } as unknown as ApiClient, get };
}

const sentWith = () => uploadAsync.mock.calls.map((call) => (call[2] as { headers: Record<string, string> }).headers.authorization);

beforeEach(() => void uploadAsync.mockReset());

describe('uploads past the client', () => {
  it('renews a session that ran out and sends the photo again', async () => {
    uploadAsync.mockResolvedValueOnce({ status: 401, body: '{}' }).mockResolvedValueOnce({ status: 200, body: JSON.stringify({ profilePhotoUrl: 'https://cdn.test/me.jpg' }) });
    const c = client();
    expect(await uploadProfilePhoto(c.client, { uri: 'file:///me.jpg', contentType: 'image/jpeg' }, t)).toEqual({
      ok: true,
      url: 'https://cdn.test/me.jpg',
      review: 'clear',
      pending: null,
    });
    expect(c.get).toHaveBeenCalledWith('/me');
    expect(sentWith()).toEqual(['Bearer old', 'Bearer new']);
  });

  it('sends a small copy of a large photo', async () => {
    uploadAsync.mockResolvedValue({ status: 200, body: JSON.stringify({ profilePhotoUrl: 'https://cdn.test/me.jpg' }) });
    await uploadProfilePhoto(client().client, { uri: 'file:///me.png', contentType: 'image/png', width: 4032, height: 4032 }, t);
    expect(uploadAsync.mock.calls[0]).toMatchObject([expect.any(String), 'file:///small.jpg', { headers: { 'content-type': 'image/jpeg' } }]);
  });

  it('renews a session that ran out and sends the voice note again', async () => {
    uploadAsync.mockResolvedValueOnce({ status: 401, body: '{}' }).mockResolvedValueOnce({ status: 201, body: JSON.stringify({ audioMediaId: 'a1', url: 'https://cdn.test/a1.m4a' }) });
    const c = client();
    expect(await uploadVoiceNote(c.client, { uri: 'file:///note.m4a' }, t)).toEqual({ ok: true, audioMediaId: 'a1', url: 'https://cdn.test/a1.m4a' });
    expect(sentWith()).toEqual(['Bearer old', 'Bearer new']);
  });

  it('says in the reader’s own words when the phone cannot reach Hevalo', async () => {
    uploadAsync.mockImplementation(async () => {
      throw new Error('java.net.UnknownHostException');
    });
    expect(await uploadVoiceNote(client().client, { uri: 'file:///note.m4a' }, t)).toEqual({ ok: false, error: 'error.offline' });
    expect(await uploadProfilePhoto(client().client, { uri: 'file:///me.jpg', contentType: 'image/jpeg' }, t)).toEqual({ ok: false, error: 'error.offline' });
  });

  it('sends once when the session is fresh, and says so when there is none', async () => {
    uploadAsync.mockResolvedValueOnce({ status: 200, body: JSON.stringify({ profilePhotoUrl: 'https://cdn.test/me.jpg' }) });
    const c = client();
    await uploadProfilePhoto(c.client, { uri: 'file:///me.jpg', contentType: 'image/jpeg' }, t);
    expect(uploadAsync).toHaveBeenCalledTimes(1);
    expect(c.get).not.toHaveBeenCalled();
    const none = { baseUrl: 'https://api.test', getAccessToken: async () => null, get: vi.fn() } as unknown as ApiClient;
    expect(await uploadProfilePhoto(none, { uri: 'file:///me.jpg', contentType: 'image/jpeg' }, t)).toEqual({ ok: false, error: 'upload.sessionExpired' });
  });
});

describe('a photo the check holds or refuses', () => {
  it('keeps the photo others see while the new one waits for a person', async () => {
    uploadAsync.mockResolvedValueOnce({
      status: 200,
      body: JSON.stringify({ profilePhotoUrl: 'https://cdn.test/old.jpg', review: 'held', profilePhotoPending: { url: 'https://media.test/private/new.webp' } }),
    });
    expect(await uploadProfilePhoto(client().client, { uri: 'file:///me.jpg', contentType: 'image/jpeg' }, t)).toEqual({
      ok: true,
      url: 'https://cdn.test/old.jpg',
      review: 'held',
      pending: { url: 'https://media.test/private/new.webp' },
    });
  });

  it('says why a group’s picture was refused, and keeps what asking a person needs', async () => {
    const refused = { code: 'PHOTO_REJECTED', message: 'rejected', reason: 'violence', reviewId: 'rv2' };
    uploadAsync.mockResolvedValueOnce({ status: 422, body: JSON.stringify(refused) });
    expect(await uploadGroupPhoto(client().client, 'g1', { uri: 'file:///g.jpg', contentType: 'image/jpeg' }, t)).toEqual({
      ok: false,
      error: 'picture.refused.violence',
      limited: false,
      rejection: refused,
    });
    expect(uploadAsync.mock.calls[0]![0]).toBe('https://api.test/groups/g1/photo');
  });
});
