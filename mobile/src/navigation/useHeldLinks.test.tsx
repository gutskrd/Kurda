// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ started: null as string | null, hear: new Set<(event: { url: string }) => void>() }));
vi.mock('expo-linking', () => ({
  getInitialURL: async () => phone.started,
  addEventListener: (_: 'url', hear: (event: { url: string }) => void) => {
    phone.hear.add(hear);
    return { remove: () => phone.hear.delete(hear) };
  },
}));
import { act, cleanup, renderHook } from '@testing-library/react';
import { linkHolding, takeHeldLink } from './heldLink';
import { useHeldLinks } from './useHeldLinks';

const PREFIXES = ['hevalo://', 'https://hevalo.app'];
type Status = Parameters<typeof useHeldLinks>[0];
const member = { emailVerified: true };
const open = (first: Status) => renderHook(({ status }: { status: Status }) => useHeldLinks(status, linkHolding(status, member), PREFIXES), { initialProps: { status: first } });
const tapped = (url: string): void => act(() => phone.hear.forEach((hear) => hear({ url })));

beforeEach(() => {
  phone.started = null;
  phone.hear.clear();
  takeHeldLink();
});
afterEach(cleanup);

describe('a link opened before the signed-in screens exist', () => {
  it('is kept while the session is still read, and left to the navigation once they stand', () => {
    const { rerender } = open('restoring');
    tapped('hevalo://app/settings');
    rerender({ status: 'signedIn' });
    expect(takeHeldLink()).toBe('/app/settings');
    expect(phone.hear.size).toBe(0);
  });

  it('is the one that started the app for somebody signed out, also after the session has been read', async () => {
    phone.started = 'https://hevalo.app/app/library/p1';
    const { rerender } = open('restoring');
    await act(async () => undefined);
    expect(takeHeldLink()).toBeNull();
    rerender({ status: 'signedOut' });
    await act(async () => undefined);
    expect(takeHeldLink()).toBe('/app/library/p1');
  });
});
