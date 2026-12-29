import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { CHAT_VOICE_GONE, CHAT_VOICE_KEPT_DAYS, type ChatVoiceLink } from '@kurda/shared';
import type { ApiClient } from '../../api/client';
import type { ApiResult } from '../../api/types';

/**
 * The voice messages heard on this phone, kept in its cache: hearing one again is instant, works without a connection and is
 * not fetched twice. The phone may clear them whenever it needs the room.
 */
const folder = (): string => `${FileSystem.cacheDirectory ?? ''}voices/`;
const fileOf = (id: string): string => `${folder()}${id}.m4a`;
const onPhone = Platform.OS !== 'web';

/** Where a voice message can be played from: its file here, fetched first when it is not. `path` asks for its link. */
export async function voiceToHear(client: ApiClient, path: string, id: string): Promise<ApiResult<string>> {
  if (onPhone && (await FileSystem.getInfoAsync(fileOf(id)).catch(() => null))?.exists) return { ok: true, data: fileOf(id) };
  const link = await client.get<ChatVoiceLink>(path);
  if (!link.ok) return link;
  if (!onPhone) return { ok: true, data: link.data.url };
  try {
    await FileSystem.makeDirectoryAsync(folder(), { intermediates: true });
    // under another name until it is whole, so half a file is never taken for the voice
    const half = `${fileOf(id)}.part`;
    const { status } = await FileSystem.downloadAsync(link.data.url, half);
    if (status !== 200) {
      await FileSystem.deleteAsync(half, { idempotent: true });
      return { ok: false, error: status === 404 ? { kind: 'client', code: CHAT_VOICE_GONE, status: 410, message: 'gone' } : { kind: 'network', message: `storage answered ${status}` } };
    }
    await FileSystem.moveAsync({ from: half, to: fileOf(id) });
    void tidy();
    return { ok: true, data: fileOf(id) };
  } catch (e) {
    return { ok: false, error: { kind: 'network', message: (e as Error)?.message ?? 'not fetched' } };
  }
}

/** The recording at `uri` was sent as message `id`: it stays here to be heard. */
export async function keepSent(uri: string, id: string): Promise<void> {
  if (!onPhone || !uri.startsWith('file:')) return;
  try {
    await FileSystem.makeDirectoryAsync(folder(), { intermediates: true });
    await FileSystem.moveAsync({ from: uri, to: fileOf(id) });
  } catch {
    // Fetched again if it is ever played.
  }
}

/** A message that was taken back leaves this phone too. */
export async function dropVoice(id: string): Promise<void> {
  if (onPhone) await FileSystem.deleteAsync(fileOf(id), { idempotent: true }).catch(() => undefined);
}

/** Nothing said to one account stays for the next one on this phone. */
export async function dropAllVoices(): Promise<void> {
  if (onPhone) await FileSystem.deleteAsync(folder(), { idempotent: true }).catch(() => undefined);
}

let tidied = false;
/** Once a run: voices past their days leave the phone as they leave the server. */
async function tidy(): Promise<void> {
  if (tidied) return;
  tidied = true;
  const oldest = Date.now() / 1000 - CHAT_VOICE_KEPT_DAYS * 86_400;
  for (const name of await FileSystem.readDirectoryAsync(folder()).catch(() => [])) {
    const file = await FileSystem.getInfoAsync(folder() + name).catch(() => null);
    if (file?.exists && file.modificationTime < oldest) await FileSystem.deleteAsync(folder() + name, { idempotent: true }).catch(() => undefined);
  }
}
