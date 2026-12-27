import { describe, expect, it } from 'vitest';
import { USERNAME_CHANGE_WAIT_DAYS, USERNAME_HOLD_DAYS, usernameChangeWay } from './username-change.js';

const NOW = new Date('2026-12-26T12:00:00Z');
const daysAgo = (days: number): Date => new Date(NOW.getTime() - days * 86_400_000);
const way = (changedAt: Date | null, knownAdult: boolean, ticket: boolean) => usernameChangeWay({ changedAt, knownAdult, ticket }, NOW);

describe('what changing a username takes', () => {
  it('is free the first time, for anyone, and leaves a ticket unused', () => {
    for (const adult of [true, false]) for (const ticket of [true, false]) expect(way(null, adult, ticket)).toEqual({ way: 'free', availableAt: null });
  });

  it('costs a known adult Zêr after that, however long ago the last change was, unless the team gave a ticket', () => {
    expect(way(daysAgo(1), true, false).way).toBe('zer');
    expect(way(daysAgo(900), true, false).way).toBe('zer');
    expect(way(daysAgo(1), true, true).way).toBe('ticket');
  });

  it('never costs anyone else anything: they wait, and a ticket ends the wait', () => {
    expect(way(daysAgo(1), false, false)).toEqual({ way: 'wait', availableAt: daysAgo(1 - USERNAME_CHANGE_WAIT_DAYS) });
    expect(way(daysAgo(1), false, true).way).toBe('ticket');
    expect(way(daysAgo(USERNAME_CHANGE_WAIT_DAYS), false, true).way).toBe('free');
  });

  it('keeps an old name past the wait, so its owner can take it back', () => {
    expect(USERNAME_HOLD_DAYS).toBeGreaterThan(USERNAME_CHANGE_WAIT_DAYS);
  });
});
