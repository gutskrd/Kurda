// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import { act, renderHook, waitFor } from '@testing-library/react';
import type { GardenAnswer, MyGarden } from '@kurda/shared';
import { ok, testAuth } from '../reports/testing/auth';
import { Providers } from '../reports/testing/harness';
import { useGarden } from './api';

/* The garden on screen is always the newest one, in whatever order the answers arrive. */

const garden = (water: number): GardenAnswer => ({ garden: { water, things: [], level: 1, gewher: 0 } as unknown as MyGarden }) as GardenAnswer;

/** A client whose answers wait until they are let through, in any order. */
function slowClient(): { reads: Array<(a: GardenAnswer) => void>; acts: Array<(a: GardenAnswer) => void> } {
  const reads: Array<(a: GardenAnswer) => void> = [];
  const acts: Array<(a: GardenAnswer) => void> = [];
  testAuth.client = {
    get: () => new Promise((done) => reads.push((a) => done(ok(a)))),
    post: () => new Promise((done) => acts.push((a) => done(ok(a)))),
  } as unknown as typeof testAuth.client;
  return { reads, acts };
}

describe('the garden shown', () => {
  it('is never put back by a read that was slower than what the learner did', async () => {
    const { reads, acts } = slowClient();
    const { result } = renderHook(() => useGarden(), { wrapper: Providers });
    await waitFor(() => expect(reads).toHaveLength(1));
    await act(async () => reads[0]!(garden(1)));
    expect(result.current.answer?.garden.water).toBe(1);
    act(() => void result.current.load());
    act(() => void result.current.act('water'));
    await act(async () => acts[0]!(garden(2)));
    await act(async () => reads[1]!(garden(1)));
    expect(result.current.answer?.garden.water).toBe(2);
  });

  it('keeps the later of two actions when the first answers last', async () => {
    const { reads, acts } = slowClient();
    const { result } = renderHook(() => useGarden(), { wrapper: Providers });
    await waitFor(() => expect(reads).toHaveLength(1));
    await act(async () => reads[0]!(garden(1)));
    act(() => void result.current.act('water'));
    act(() => void result.current.act('harvest'));
    await act(async () => acts[1]!(garden(3)));
    await act(async () => acts[0]!(garden(2)));
    expect(result.current.answer?.garden.water).toBe(3);
  });
});
