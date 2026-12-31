import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { APP_VERSION } from '../feedback/appInfo';
import { lastGarden } from './lastGarden';

const kept = (garden: unknown, userId = 'me') => JSON.stringify({ userId, app: APP_VERSION, seen: garden });

describe('the garden as it last looked', () => {
  it('is this account’s own, or none', () => {
    const garden = { level: 2, things: [{ kind: 'well', u: 1, v: 1, stage: 2, level: 1, ready: false }], tiles: [], stones: 3 };
    expect(lastGarden.parse(kept(garden), 'me')).toEqual(garden);
    expect(lastGarden.parse(kept(garden, 'you'), 'me')).toBeNull();
  });

  it('leaves out what this app does not know, and is none when it cannot be read', () => {
    const strange = { level: 1, theme: 'moonbase', things: [{ kind: 'rocket', u: 0, v: 0, stage: 2, ready: false }] };
    expect(lastGarden.parse(kept(strange), 'me')).toEqual({ level: 1, theme: 'default', things: [] });
    for (const raw of [null, '', '{', 'null', kept(undefined), kept({ level: 1 })]) expect(lastGarden.parse(raw, 'me')).toBeNull();
  });
});
