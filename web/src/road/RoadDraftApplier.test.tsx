/** A road built before the account existed is sealed onto it once, and only when the account has none. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { RoadDraftApplier } from './RoadDraftApplier';
import { keepRoadDraft, peekRoadDraft } from './draft';
import { renderApp, jsonResponse } from '../test/utils';

const plan = { name: 'Rojda', title: null, dialect: 'kmr', for: 'partner', level: 'new', goal: 30, when: 'bed' } as const;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function signedInAs(road: unknown, putStatus = 200) {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith('/me/road')) return putStatus === 200 ? jsonResponse(200, { road: { ...plan, sealedAt: '2026-12-04T10:00:00Z' }, goal: { goal: 30 } }) : jsonResponse(putStatus, { error: { code: 'VALIDATION', message: 'no' } });
    if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'u1', username: 'rojda', displayName: null, emailVerified: true, road } });
    return jsonResponse(200, {});
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const puts = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/me/road'));

describe('RoadDraftApplier', () => {
  it('seals the waiting road onto an account without one, then forgets it', async () => {
    keepRoadDraft(plan);
    const fetchMock = signedInAs(null);
    renderApp(<RoadDraftApplier />);
    await waitFor(() => expect(puts(fetchMock)).toHaveLength(1));
    expect(JSON.parse(String(puts(fetchMock)[0]![1]?.body))).toEqual(plan);
    await waitFor(() => expect(peekRoadDraft()).toBeNull());
  });

  it('leaves a road the account already has alone and drops the draft', async () => {
    keepRoadDraft(plan);
    const fetchMock = signedInAs({ name: 'Azad', title: null, for: 'self', level: 'talk', sealedAt: '2026-11-01T10:00:00Z' });
    renderApp(<RoadDraftApplier />);
    await waitFor(() => expect(peekRoadDraft()).toBeNull());
    expect(puts(fetchMock)).toHaveLength(0);
  });

  it('drops a draft the server refuses rather than sending it again', async () => {
    keepRoadDraft(plan);
    const fetchMock = signedInAs(null, 400);
    renderApp(<RoadDraftApplier />);
    await waitFor(() => expect(peekRoadDraft()).toBeNull());
    expect(puts(fetchMock)).toHaveLength(1);
  });

  it('does nothing for a visitor', async () => {
    keepRoadDraft(plan);
    const fetchMock = vi.fn(async () => jsonResponse(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    renderApp(<RoadDraftApplier />);
    await new Promise((r) => setTimeout(r, 50));
    expect(puts(fetchMock)).toHaveLength(0);
    expect(peekRoadDraft()).toEqual(plan);
  });
});
