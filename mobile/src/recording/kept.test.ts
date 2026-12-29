import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The phone's cache folder and what the network answers. */
const phone = vi.hoisted(() => ({
  files: new Map<string, { size: number; at: number }>(),
  asked: [] as string[],
  answer: { status: 200, size: 60_000 } as { status: number; size: number } | null,
  at: 1000,
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  makeDirectoryAsync: async () => undefined,
  getInfoAsync: async (uri: string) => {
    const file = phone.files.get(uri);
    return file ? { exists: true, size: file.size, modificationTime: file.at } : { exists: false };
  },
  readDirectoryAsync: async (dir: string) => [...phone.files.keys()].map((uri) => uri.slice(dir.length)),
  downloadAsync: async (url: string, to: string) => {
    phone.asked.push(url);
    if (!phone.answer) throw new Error('no connection');
    phone.files.set(to, { size: phone.answer.size, at: phone.at });
    return { status: phone.answer.status };
  },
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    phone.files.set(to, phone.files.get(from)!);
    phone.files.delete(from);
  },
  deleteAsync: async (uri: string) => void phone.files.delete(uri),
}));

const SHEV = 'https://media.test/lesson-audio/shev.wav';
let kept: typeof import('./kept');
beforeEach(async () => {
  vi.resetModules();
  phone.files.clear();
  phone.asked = [];
  phone.answer = { status: 200, size: 60_000 };
  kept = await import('./kept');
});
afterEach(() => vi.useRealTimers());

describe('a recording heard on this phone', () => {
  it('is fetched once, however often it is played, also by two who ask at once', async () => {
    expect(kept.recordingHere(SHEV)).toBeNull();
    const [a, b] = await Promise.all([kept.recordingAt(SHEV), kept.recordingAt(SHEV)]);
    expect(a).toMatch(/^file:\/\/\/cache\/recordings\/[0-9a-f]{16}\.wav$/);
    expect(b).toBe(a);
    expect(await kept.recordingAt(SHEV)).toBe(a);
    expect(kept.recordingHere(SHEV)).toBe(a);
    expect(phone.asked).toEqual([SHEV]);
  });

  it('is played from the network when it cannot be kept, and tried again the next time', async () => {
    phone.answer = { status: 503, size: 12 };
    expect(await kept.recordingAt(SHEV)).toBe(SHEV);
    phone.answer = null;
    expect(await kept.recordingAt(SHEV)).toBe(SHEV);
    expect(phone.files.size).toBe(0);
    phone.answer = { status: 200, size: 60_000 };
    expect(await kept.recordingAt(SHEV)).toMatch(/^file:/);
  });

  it('is left alone when it is a file already, or an address that runs out', async () => {
    for (const url of ['file:///take.m4a', 'https://media.test/voice.m4a?signature=1', 'http://localhost:9455/a.wav']) expect(await kept.recordingAt(url)).toBe(url);
    expect(phone.asked).toEqual([]);
  });

  it('is fetched again once the phone or its owner has cleared the cache', async () => {
    await kept.recordingAt(SHEV);
    phone.files.clear();
    kept.forgetRecordings();
    expect(kept.recordingHere(SHEV)).toBeNull();
    await kept.recordingAt(SHEV);
    expect(phone.asked).toEqual([SHEV, SHEV]);
  });
});

it('that would not play is not kept', async () => {
  await kept.recordingAt(SHEV);
  await kept.dropRecording(SHEV);
  expect(phone.files.size).toBe(0);
  await kept.recordingAt(SHEV);
  expect(phone.asked).toHaveLength(2);
});

describe('what a lesson will play', () => {
  it('comes one after another, each once, until the lesson is left', async () => {
    let left = 2;
    await kept.fetchRecordings([SHEV, SHEV, 'https://media.test/b.wav', 'https://media.test/c.wav'], () => left-- > 0);
    expect(phone.asked).toEqual([SHEV, 'https://media.test/b.wav']);
  });
});

it('makes room by letting the oldest go, not what was just heard', async () => {
  for (let i = 0; i < 5; i += 1) phone.files.set(`file:///cache/recordings/old-${i}.wav`, { size: 9_000_000, at: i });
  const now = await kept.recordingAt(SHEV);
  await vi.waitFor(() => expect(phone.files.size).toBe(4));
  expect([...phone.files.keys()]).toEqual(['file:///cache/recordings/old-2.wav', 'file:///cache/recordings/old-3.wav', 'file:///cache/recordings/old-4.wav', now]);
});
