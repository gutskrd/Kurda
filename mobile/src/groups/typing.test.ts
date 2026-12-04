import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import type { ApiClient } from '../api/client';
import { sendGroupTyping } from './api';

describe('saying you are typing in a group', () => {
  const client = () => ({ post: vi.fn(async () => ({ ok: true, data: { ok: true } })) });

  it('goes over the live connection when it is open, and asks nothing of the API', () => {
    const api = client();
    const realtime = { sendTyping: vi.fn(() => true) };
    sendGroupTyping(api as unknown as ApiClient, 'g1', realtime);
    expect(realtime.sendTyping).toHaveBeenCalledWith({ group: 'g1' });
    expect(api.post).not.toHaveBeenCalled();
  });

  it('goes over HTTP when the connection is not open, or there is none', () => {
    for (const realtime of [{ sendTyping: () => false }, null, undefined]) {
      const api = client();
      sendGroupTyping(api as unknown as ApiClient, 'g1', realtime);
      expect(api.post).toHaveBeenCalledWith('/groups/g1/chat/typing');
    }
  });
});
