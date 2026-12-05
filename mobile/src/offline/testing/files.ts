/**
 * expo-file-system/legacy for tests of downloads: files kept in memory under a documents folder, and recordings
 * "fetched" from `served`, an address and the bytes it answers with, so a test can cut a download short or send a file
 * of the wrong size. Wire it with `vi.mock('expo-file-system/legacy', () => import('…/offline/testing/files'))`.
 */
export const documentDirectory = 'file:///docs/';

/** What is saved, by address: its text, or a recording's size. */
export const files = new Map<string, string | number>();
/** What each address on the web answers with: a size, or a status other than 200. */
export const served = new Map<string, number | { status: number }>();
/** Every address fetched, in order. */
export const fetched: string[] = [];

export function resetFiles(): void {
  files.clear();
  served.clear();
  fetched.length = 0;
}

export async function makeDirectoryAsync(): Promise<void> {}

export async function writeAsStringAsync(uri: string, text: string): Promise<void> {
  files.set(uri, text);
}

export async function readAsStringAsync(uri: string): Promise<string> {
  const text = files.get(uri);
  if (typeof text !== 'string') throw new Error(`no file at ${uri}`);
  return text;
}

export async function getInfoAsync(uri: string): Promise<{ exists: true; size: number } | { exists: false }> {
  const kept = files.get(uri);
  if (kept === undefined) return { exists: false };
  return { exists: true, size: typeof kept === 'number' ? kept : kept.length };
}

export async function deleteAsync(uri: string): Promise<void> {
  for (const key of [...files.keys()]) if (key === uri || key.startsWith(uri.endsWith('/') ? uri : `${uri}/`)) files.delete(key);
}

export async function downloadAsync(url: string, uri: string): Promise<{ status: number; uri: string }> {
  fetched.push(url);
  const answer = served.get(url);
  if (answer === undefined) throw new Error('offline');
  if (typeof answer !== 'number') return { status: answer.status, uri };
  files.set(uri, answer);
  return { status: 200, uri };
}
