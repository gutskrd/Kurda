import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { ROJ_VIDEO_MAX_BYTES, type RojVideoType, type RojVideoUpload } from '@kurda/shared';
import type { ApiClient } from '../../api/client';
import { describeError, isOffline, notReached, type Translate } from '../../api/errors';

/**
 * A video on its way up: the server names a private place for it and the phone puts the file straight there. Where that
 * place cannot be reached, as behind some companies' networks, it goes by way of the server instead.
 */
export type FilmUpload = { ok: true; id: string } | { ok: false; error: string; offline?: boolean };

type Put = (url: string, uri: string, headers: Record<string, string>, onProgress: (fraction: number) => void) => Promise<{ status: number }>;

const nativePut: Put = async (url, uri, headers, onProgress) => {
  const task = FileSystem.createUploadTask(
    url,
    uri,
    { httpMethod: 'PUT', headers, uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT },
    (p) => onProgress(p.totalBytesExpectedToSend > 0 ? Math.min(1, p.totalBytesSent / p.totalBytesExpectedToSend) : 0),
  );
  const res = await task.uploadAsync();
  if (!res) throw new Error('upload cancelled');
  return { status: res.status };
};

const webPut: Put = async (url, uri, headers) => {
  const res = await fetch(url, { method: 'PUT', headers, body: await (await fetch(uri)).blob() });
  return { status: res.status };
};

const bytesOf = async (uri: string): Promise<number> => {
  if (Platform.OS === 'web') return (await (await fetch(uri)).blob()).size;
  const info = await FileSystem.getInfoAsync(uri);
  return info.exists ? info.size : 0;
};

export interface FilmDeps {
  put: Put;
  bytesOf: (uri: string) => Promise<number>;
}
const usual: FilmDeps = { put: Platform.OS === 'web' ? webPut : nativePut, bytesOf };

const fine = (status: number): boolean => status >= 200 && status < 300;
/** An iPhone keeps its recordings in Apple's own wrapping, with the same picture and sound inside. */
export const typeOfFilm = (uri: string): RojVideoType => (/\.mov$/i.test(uri) ? 'video/quicktime' : 'video/mp4');

export async function uploadFilm(client: ApiClient, uri: string, t: Translate, onProgress: (fraction: number) => void, deps: FilmDeps = usual): Promise<FilmUpload> {
  const bytes = await deps.bytesOf(uri).catch(() => 0);
  if (bytes === 0 || bytes > ROJ_VIDEO_MAX_BYTES) return { ok: false, error: t('roj.film.unusable') };
  const type = typeOfFilm(uri);
  const place = await client.post<RojVideoUpload>('/roj/videos', { type, bytes });
  if (!place.ok) return { ok: false, error: describeError(place.error, t), offline: isOffline(place.error) || notReached(place.error) };
  const { id, upload } = place.data;
  const straight = await deps.put(upload.url, uri, upload.headers, onProgress).catch(() => null);
  if (straight && fine(straight.status)) return { ok: true, id };

  const token = await client.getAccessToken();
  if (!token) return { ok: false, error: t('upload.sessionExpired') };
  const around = await deps.put(`${client.baseUrl}/roj/videos/${id}`, uri, { authorization: `Bearer ${token}`, 'content-type': type }, onProgress).catch(() => null);
  if (!around) return { ok: false, error: t('error.offline'), offline: true };
  return fine(around.status) ? { ok: true, id } : { ok: false, error: t('error.generic') };
}
