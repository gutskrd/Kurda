// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';

const keystore = vi.hoisted(() => ({ getItemAsync: vi.fn(), setItemAsync: vi.fn(), deleteItemAsync: vi.fn() }));
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => keystore);

import { SecureTokenStorage } from './storage';

beforeEach(() => vi.clearAllMocks());

it('holds no session while the keystore cannot be read, and leaves in it what it holds', async () => {
  const tokens = { accessToken: 'acc-1', refreshToken: 'ref-1' };
  const storage = new SecureTokenStorage();
  keystore.getItemAsync.mockRejectedValue(new Error('locked'));
  expect(await storage.get()).toBeNull();
  expect(keystore.deleteItemAsync).not.toHaveBeenCalled();
  keystore.getItemAsync.mockResolvedValue(JSON.stringify(tokens));
  expect(await storage.get()).toEqual(tokens);
});

it('reads the keystore once, however much is asked with the session', async () => {
  const tokens = { accessToken: 'acc-1', refreshToken: 'ref-1' };
  const storage = new SecureTokenStorage();
  keystore.getItemAsync.mockResolvedValue(JSON.stringify(tokens));
  for (let i = 0; i < 20; i += 1) expect(await storage.get()).toEqual(tokens);
  expect(keystore.getItemAsync).toHaveBeenCalledTimes(1);
  await storage.set({ accessToken: 'acc-2', refreshToken: 'ref-2' });
  expect((await storage.get())?.accessToken).toBe('acc-2');
  expect(keystore.getItemAsync).toHaveBeenCalledTimes(1);
});

it('does not bring a session back that was signed out while the keystore was being read', async () => {
  const storage = new SecureTokenStorage();
  let read: (raw: string) => void = () => undefined;
  keystore.getItemAsync.mockImplementationOnce(() => new Promise((resolve) => (read = resolve)));
  const slow = storage.get();
  await vi.waitFor(() => expect(keystore.getItemAsync).toHaveBeenCalled());
  await storage.clear();
  read(JSON.stringify({ accessToken: 'acc-1', refreshToken: 'ref-1' }));
  expect(await slow).toBeNull();
  keystore.getItemAsync.mockResolvedValue(null);
  expect(await storage.get()).toBeNull();
});
