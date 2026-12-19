import { describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../lib/api';
import type { SessionUser } from '../lib/types';
import { reportPlace } from './place';

const here = (country: string | null, subdivision: string | null = null) =>
  ({ id: 'u1', here: { country, subdivision, signupAge: 13, childProfileUntil: 13, social: null } }) as unknown as SessionUser;

const clientAnswering = (user: SessionUser) => {
  const put = vi.fn(async () => ({ ok: true as const, data: { user } }));
  return { client: { put } as unknown as ApiClient, put };
};

describe('telling the server which state a visit comes from', () => {
  it('asks only for an account in a country whose rules name states', async () => {
    const ask = vi.fn(async () => 'US-TN');
    const { client, put } = clientAnswering(here('US', 'US-TN'));
    expect(await reportPlace(client, here('NL'), ask)).toBeNull();
    expect(await reportPlace(client, here(null), ask)).toBeNull();
    expect(ask).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('passes a new state on and hands back the account the server answers with', async () => {
    const answered = here('US', 'US-TN');
    const { client, put } = clientAnswering(answered);
    expect(await reportPlace(client, here('US'), async () => 'US-TN')).toBe(answered);
    expect(put).toHaveBeenCalledWith('/me/place', { subdivision: 'US-TN' });
  });

  it('says nothing when the state is the one kept, or when the edge could not say', async () => {
    const { client, put } = clientAnswering(here('US'));
    expect(await reportPlace(client, here('US', 'US-TN'), async () => 'US-TN')).toBeNull();
    expect(await reportPlace(client, here('US'), async () => null)).toBeNull();
    expect(await reportPlace(client, here('US', 'US-TN'), async () => undefined)).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });

  it('clears a state kept from before once the edge places the visit elsewhere', async () => {
    const { client, put } = clientAnswering(here('US'));
    await reportPlace(client, here('US', 'US-GA'), async () => null);
    expect(put).toHaveBeenCalledWith('/me/place', { subdivision: null });
  });
});
