// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));

import { COUCH_DEFAULTS, type CouchState } from '@kurda/shared';
import { readKept, showsOutcome, writeKept } from './couchEvening';

const at = (phase: CouchState['phase']): CouchState => ({ phase }) as CouchState;

afterEach(() => localStorage.clear());

describe('the couch evening', () => {
  it('holds back a tap that shows the room something new, and only that', () => {
    expect(showsOutcome(at('vote'), at('guess'))).toBe(true);
    expect(showsOutcome(at('vote'), at('reveal'))).toBe(true);
    // going to the vote shows nothing an undo could not take back, nor does a vote that leaves the vote open
    expect(showsOutcome(at('clues'), at('vote'))).toBe(false);
    expect(showsOutcome(at('vote'), at('vote'))).toBe(false);
  });

  it('remembers the names and the game’s settings for the next evening', async () => {
    await writeKept({ names: ['Rojda', 'Azad', 'Berfîn'], settings: COUCH_DEFAULTS });
    expect(await readKept()).toEqual({ names: ['Rojda', 'Azad', 'Berfîn'], settings: COUCH_DEFAULTS });
  });

  it('forgets what it cannot read rather than failing', async () => {
    expect(await readKept()).toBeNull();
    localStorage.setItem('hevalo_couch_v1', '{not json');
    expect(await readKept()).toBeNull();
  });
});
