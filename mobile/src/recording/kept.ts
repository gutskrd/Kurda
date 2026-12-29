import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * The recordings of words and sentences heard on this phone, kept in its cache. The same word comes back many times in a
 * lesson and in the ones after it, and fetched once it starts at once, costs nobody any data and plays without a
 * connection. A recording's address never gets another recording, so what is kept never has to be asked about again.
 */
const folder = (): string => `${FileSystem.cacheDirectory ?? ''}recordings/`;
const onPhone = Platform.OS !== 'web';

/** Room for some six hundred words; the ones kept longest go first. */
const ROOM_BYTES = 40_000_000;

/** Two 32-bit FNV-1a hashes side by side: a short, stable name for a recording's address, with its kind. */
export function recordingName(url: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < url.length; i++) {
    const c = url.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x811c9dc5) >>> 0;
  }
  const ext = /\.(mp3|m4a|aac|wav|ogg|opus|webm)(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase() ?? 'audio';
  return `${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}.${ext}`;
}

/** A plain address that anybody may fetch. One with a signature runs out, and a file is on the phone already. */
const keepable = (url: string): boolean => onPhone && /^https:\/\/[^?#]+$/i.test(url);

/** What is on its way, so that a recording asked for twice at once is fetched once. */
const coming = new Map<string, Promise<string>>();
/** The files this run has seen here. */
const here = new Map<string, string>();

/** The file of a recording already known to be here, for what cannot wait to look. */
export const recordingHere = (url: string): string | null => here.get(url) ?? null;

/** The cache was emptied. */
export const forgetRecordings = (): void => here.clear();

/** Where to play `url` from: its file on this phone, fetched whole first when it is not here, or `url` when that fails. */
export function recordingAt(url: string): Promise<string> {
  if (!keepable(url)) return Promise.resolve(url);
  const asked = coming.get(url);
  if (asked) return asked;
  const got = fetched(url)
    .then((file) => {
      if (file) here.set(url, file);
      return file ?? url;
    })
    .catch(() => url)
    .finally(() => coming.delete(url));
  coming.set(url, got);
  return got;
}

async function fetched(url: string): Promise<string | null> {
  const file = folder() + recordingName(url);
  const kept = await FileSystem.getInfoAsync(file);
  if (kept.exists && kept.size > 0) return file;
  await FileSystem.makeDirectoryAsync(folder(), { intermediates: true });
  // under another name until it is whole, so half a file is never taken for the recording
  const half = `${file}.part`;
  const { status } = await FileSystem.downloadAsync(url, half);
  if (status !== 200) {
    await FileSystem.deleteAsync(half, { idempotent: true });
    return null;
  }
  await FileSystem.moveAsync({ from: half, to: file });
  void tidy().catch(() => undefined);
  return file;
}

/** A kept file that would not play goes, so that the next try asks for the recording again. */
export async function dropRecording(url: string): Promise<void> {
  here.delete(url);
  if (keepable(url)) await FileSystem.deleteAsync(folder() + recordingName(url), { idempotent: true }).catch(() => undefined);
}

/** Fetches what will be heard soon, one after another so that it is never in the way of what is asked for now. */
export async function fetchRecordings(urls: Iterable<string>, going: () => boolean = () => true): Promise<void> {
  for (const url of new Set(urls)) {
    if (!going()) return;
    await recordingAt(url);
  }
}

let tidied = false;
/** Once a run, when there is more than its room: the oldest go until a quarter of it is free. */
async function tidy(): Promise<void> {
  if (tidied) return;
  tidied = true;
  const files: { uri: string; size: number; at: number }[] = [];
  for (const name of await FileSystem.readDirectoryAsync(folder())) {
    const info = await FileSystem.getInfoAsync(folder() + name);
    if (info.exists) files.push({ uri: folder() + name, size: info.size, at: info.modificationTime });
  }
  let bytes = files.reduce((sum, f) => sum + f.size, 0);
  if (bytes <= ROOM_BYTES) return;
  for (const file of files.sort((a, b) => a.at - b.at)) {
    if (bytes <= ROOM_BYTES * 0.75) return;
    await FileSystem.deleteAsync(file.uri, { idempotent: true });
    for (const [url, uri] of here) if (uri === file.uri) here.delete(url);
    bytes -= file.size;
  }
}
