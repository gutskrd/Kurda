import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { CHAT_VOICE_TYPES, type ChatVoiceType, type ChatVoiceUpload } from '@kurda/shared';
import type { ApiClient } from '../../api/client';
import type { ApiResult } from '../../api/types';

/**
 * A voice message on its way. The recording goes straight into storage with a link the server signs for it, and by way of the
 * server where a network does not let the phone reach storage. What has arrived is remembered, so trying again after a lost
 * answer sends the message and not the recording once more.
 */

/** A recording made for a chat: its file on this phone, how long it runs, and the bars it is drawn as. */
export interface VoiceTake {
  uri: string;
  ms: number;
  bars: string;
}

/** The server's word for a recording that an earlier try sent already. */
export const VOICE_SENT = 'VOICE_SENT';

/** The recordings already in storage, by their file here. */
const arrived = new Map<string, string>();

async function put(url: string, uri: string, headers: Record<string, string>): Promise<number> {
  if (Platform.OS === 'web') return (await fetch(url, { method: 'PUT', headers, body: await (await fetch(uri)).blob() })).status;
  return (await FileSystem.uploadAsync(url, uri, { httpMethod: 'PUT', headers, uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT })).status;
}

async function sizeOf(uri: string): Promise<{ bytes: number; type: ChatVoiceType }> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    return { bytes: blob.size, type: CHAT_VOICE_TYPES.find((t) => blob.type.startsWith(t)) ?? 'audio/webm' };
  }
  const file = await FileSystem.getInfoAsync(uri);
  return { bytes: file.exists ? file.size : 0, type: 'audio/mp4' };
}

/** It was not reached, or did not take the recording: the message waits, to be tried again. */
const waits = (message: string): ApiResult<never> => ({ ok: false, error: { kind: 'network', message } });
/** Already there, from a try whose answer was lost, counts as arrived. */
const taken = (status: number): boolean => (status >= 200 && status < 300) || status === 412;

/** Its place in storage, once it is there, or why it is not. */
async function putVoice(client: ApiClient, take: VoiceTake): Promise<ApiResult<string>> {
  const had = arrived.get(take.uri);
  if (had) return { ok: true, data: had };
  try {
    const { bytes, type } = await sizeOf(take.uri);
    const made = await client.post<ChatVoiceUpload>('/chat/voices', { type, bytes, bars: take.bars });
    if (!made.ok) return made;
    const { id, upload } = made.data;
    let status = upload ? await put(upload.url, take.uri, upload.headers).catch(() => 0) : 0;
    if (!taken(status)) {
      const token = await client.getAccessToken();
      status = await put(`${client.baseUrl}/chat/voices/${id}`, take.uri, { 'content-type': type, ...(token ? { authorization: `Bearer ${token}` } : null) });
    }
    if (!taken(status)) return waits(`the recording was refused with ${status}`);
    arrived.set(take.uri, id);
    return { ok: true, data: id };
  } catch (e) {
    return waits((e as Error)?.message ?? 'the recording was not sent');
  }
}

/** Puts a recording into storage and sends the message that holds it, with `tell`. */
export async function sendVoice<T>(client: ApiClient, take: VoiceTake, tell: (id: string) => Promise<ApiResult<T>>): Promise<ApiResult<T>> {
  const there = await putVoice(client, take);
  if (!there.ok) return there;
  const sent = await tell(there.data);
  if (sent.ok) arrived.delete(take.uri);
  else if (sent.error.code === 'VOICE_NOT_ARRIVED' || sent.error.code === 'VOICE_NOT_FOUND') {
    // Not in storage after all, or cleared from it since: the next try takes it there again.
    arrived.delete(take.uri);
    return waits(sent.error.message);
  }
  return sent;
}
