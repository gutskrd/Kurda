import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
const phone = vi.hoisted(() => ({ files: new Map<string, number>(), status: 200, fetched: [] as string[] }));
vi.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  makeDirectoryAsync: async () => undefined,
  getInfoAsync: async (uri: string) => (phone.files.has(uri) ? { exists: true, size: 1, modificationTime: phone.files.get(uri) } : { exists: false }),
  downloadAsync: async (url: string, to: string) => {
    phone.fetched.push(url);
    phone.files.set(to, Date.now() / 1000);
    return { status: phone.status };
  },
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    phone.files.delete(from);
    phone.files.set(to, Date.now() / 1000);
  },
  deleteAsync: async (uri: string) => {
    for (const file of [...phone.files.keys()]) if (file.startsWith(uri)) phone.files.delete(file);
  },
  readDirectoryAsync: async (folder: string) => [...phone.files.keys()].filter((f) => f.startsWith(folder)).map((f) => f.slice(folder.length)),
}));
import type { ApiClient } from '../../api/client';
import { dropAllVoices, dropVoice, keepSent, voiceToHear } from './files';

const get = vi.fn(async () => ({ ok: true, data: { url: 'https://store.test/a?signed' } }));
const client = { get } as unknown as ApiClient;
const FILE = 'file:///cache/voices/m1.m4a';

beforeEach(() => {
  phone.files.clear();
  phone.status = 200;
  phone.fetched = [];
  get.mockClear();
});

describe('the voices heard on this phone', () => {
  it('are fetched once and played from here after that; those past their days leave', async () => {
    const old = 'file:///cache/voices/old.m4a';
    phone.files.set(old, Date.now() / 1000 - 91 * 86_400);
    expect(await voiceToHear(client, '/chat/u2/messages/m1/voice', 'm1')).toEqual({ ok: true, data: FILE });
    expect(await voiceToHear(client, '/chat/u2/messages/m1/voice', 'm1')).toEqual({ ok: true, data: FILE });
    expect(get).toHaveBeenCalledTimes(1);
    expect(phone.fetched).toHaveLength(1);
    await vi.waitFor(() => expect(phone.files.has(old)).toBe(false));
    expect([...phone.files.keys()]).toEqual([FILE]);
  });

  it('are gone where storage no longer has them, and nothing of the answer is kept', async () => {
    phone.status = 404;
    const res = await voiceToHear(client, '/chat/u2/messages/m1/voice', 'm1');
    expect(res.ok ? null : res.error.code).toBe('VOICE_GONE');
    expect(phone.files.size).toBe(0);
  });

  it('hold the one just sent, until it is taken back or the account leaves', async () => {
    phone.files.set('file:///cache/Audio/take.m4a', 1);
    await keepSent('file:///cache/Audio/take.m4a', 'm1');
    expect([...phone.files.keys()]).toEqual([FILE]);
    expect(await voiceToHear(client, '/x', 'm1')).toEqual({ ok: true, data: FILE });
    expect(get).not.toHaveBeenCalled();
    await dropVoice('m1');
    expect(phone.files.size).toBe(0);
    phone.files.set(FILE, 1);
    await dropAllVoices();
    expect(phone.files.size).toBe(0);
  });
});
