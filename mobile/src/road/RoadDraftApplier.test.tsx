// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
const auth = vi.hoisted(() => ({
  status: 'signedIn' as 'signedIn' | 'signedOut',
  user: null as null | { id: string; kind?: 'person' | 'child'; road?: unknown },
  client: { put: vi.fn() },
  refreshUser: vi.fn(),
  keepRoad: vi.fn(),
}));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }));
import { cleanup, render, waitFor } from '@testing-library/react';
import type { RoadPlan, RoadView } from '@kurda/shared';
import { memoryStore } from '../keyboard/deviceStore';
import { keepRoadDraft, readRoadDraft, setDraftStore } from './draft';
import { RoadDraftApplier } from './RoadDraftApplier';
import { onRoadSealed, takeRoadSealed } from './sealMoment';

const plan: RoadPlan = { name: 'Rojîn', title: null, dialect: 'kmr', for: 'family', level: 'some', goal: 20, when: 'breakfast' };
const sealed: RoadView = { name: 'Rojîn', title: null, dialect: 'kmr', for: 'family', level: 'some', when: 'breakfast', sealedAt: '2026-12-04T10:00:00Z' };

beforeEach(async () => {
  setDraftStore(memoryStore());
  await keepRoadDraft(plan);
  auth.status = 'signedIn';
});

afterEach(() => {
  cleanup();
  auth.client.put.mockReset();
  auth.refreshUser.mockReset();
  auth.keepRoad.mockReset();
  auth.user = null;
  takeRoadSealed();
});

describe('sealing the road built before the account', () => {
  it('seals the kept road to an account without one, then forgets it', async () => {
    auth.user = { id: 'u1', road: null };
    const goal = { goal: 20, effectiveGoal: 20, earnedXp: 0, progress: 0, completed: false };
    auth.client.put.mockResolvedValue({ ok: true, data: { road: sealed, goal } });
    const heard = vi.fn();
    const stop = onRoadSealed(heard);
    render(<RoadDraftApplier />);
    await waitFor(() => expect(auth.keepRoad).toHaveBeenCalledWith(sealed));
    expect(auth.client.put).toHaveBeenCalledWith('/me/road', plan);
    expect(await readRoadDraft()).toBeNull();
    expect(takeRoadSealed()).toBe(true);
    // Learn shows the goal the road set, whatever it read before.
    expect(heard).toHaveBeenCalledWith(goal);
    stop();
  });

  it('leaves an account’s own road alone and drops the kept one', async () => {
    auth.user = { id: 'u1', road: sealed };
    render(<RoadDraftApplier />);
    await waitFor(async () => expect(await readRoadDraft()).toBeNull());
    expect(auth.client.put).not.toHaveBeenCalled();
  });

  it('asks /me once when a fresh sign-in has not said whether there is a road, then seals', async () => {
    auth.user = { id: 'u1' };
    auth.refreshUser.mockResolvedValue(undefined);
    auth.client.put.mockResolvedValue({ ok: true, data: { road: sealed } });
    const view = render(<RoadDraftApplier />);
    await waitFor(() => expect(auth.refreshUser).toHaveBeenCalledTimes(1));
    expect(auth.client.put).not.toHaveBeenCalled();
    // The answer arrives while the first turn may still be out: it is looked at once that turn is over.
    auth.user = { id: 'u1', road: null };
    view.rerender(<RoadDraftApplier />);
    await waitFor(() => expect(auth.client.put).toHaveBeenCalledTimes(1));
    expect(auth.refreshUser).toHaveBeenCalledTimes(1);
  });

  it('forgets a road the server refuses, so it is not refused again', async () => {
    auth.user = { id: 'u1', road: null };
    auth.client.put.mockResolvedValue({ ok: false, error: { kind: 'client', status: 400, code: 'INVALID_ROAD', message: 'bad' } });
    render(<RoadDraftApplier />);
    await waitFor(async () => expect(await readRoadDraft()).toBeNull());
    expect(auth.keepRoad).not.toHaveBeenCalled();
  });

  it('keeps the road for later when the server cannot be reached', async () => {
    auth.user = { id: 'u1', road: null };
    auth.client.put.mockResolvedValue({ ok: false, error: { kind: 'network', message: 'offline' } });
    render(<RoadDraftApplier />);
    await waitFor(() => expect(auth.client.put).toHaveBeenCalledTimes(1));
    expect(await readRoadDraft()).toEqual(plan);
  });

  it('never gives a child’s profile a road, nor acts while signed out', async () => {
    auth.user = { id: 'c1', kind: 'child', road: null };
    const view = render(<RoadDraftApplier />);
    auth.status = 'signedOut';
    auth.user = null;
    view.rerender(<RoadDraftApplier />);
    await new Promise((r) => setTimeout(r, 20));
    expect(auth.client.put).not.toHaveBeenCalled();
    expect(auth.refreshUser).not.toHaveBeenCalled();
    expect(await readRoadDraft()).toEqual(plan);
  });
});
