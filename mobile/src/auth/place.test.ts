import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
import type { ApiClient } from '../api/client';
import type { SessionUser } from './AuthContext';
import { reportPlace } from './place';

const here = (country: string | null, subdivision: string | null = null) =>
  ({ id: 'u1', here: { country, subdivision, signupAge: 13, childProfileUntil: 13, social: null } }) as unknown as SessionUser;

const clientAnswering = (user: SessionUser) => {
  const put = vi.fn(async () => ({ ok: true as const, data: { user } }));
  return { client: { put } as unknown as ApiClient, put };
};

describe('telling the server which state the phone is in', () => {
  it('asks only for an account in a country whose rules name states', async () => {
    const ask = vi.fn(async () => 'US-TN');
    const { client, put } = clientAnswering(here('US', 'US-TN'));
    expect(await reportPlace(client, here('TR'), ask)).toBeNull();
    expect(ask).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('passes a new state on, clears an old one, and hands back the account the server answers with', async () => {
    const answered = here('US', 'US-MS');
    const { client, put } = clientAnswering(answered);
    expect(await reportPlace(client, here('US'), async () => 'US-MS')).toBe(answered);
    expect(put).toHaveBeenCalledWith('/me/place', { subdivision: 'US-MS' });
    await reportPlace(client, here('US', 'US-MS'), async () => null);
    expect(put).toHaveBeenLastCalledWith('/me/place', { subdivision: null });
  });

  it('says nothing when the state is the one kept, or when the website could not be asked', async () => {
    const { client, put } = clientAnswering(here('US'));
    expect(await reportPlace(client, here('US', 'US-GA'), async () => 'US-GA')).toBeNull();
    expect(await reportPlace(client, here('US', 'US-GA'), async () => undefined)).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });
});
