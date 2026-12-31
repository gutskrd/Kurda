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
