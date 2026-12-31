import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { APP_VERSION } from '../feedback/appInfo';
import { lastRoad } from './lastRoad';

const kept = (seen: unknown, over: Record<string, unknown> = {}) => JSON.stringify({ userId: 'me', app: APP_VERSION, seen, ...over });
const courses = [{ course: { id: 'c1', title: 'Kurmancî' }, map: { course: { id: 'c1', title: 'Kurmancî' }, units: [] } }];

describe('the road as it last stood', () => {
  it('is this account’s own, as this version of the app kept it', () => {
    const road = { courses, due: 4, openReview: null };
    expect(lastRoad.parse(kept(road), 'me')).toEqual(road);
    expect(lastRoad.parse(kept(road, { userId: 'you' }), 'me')).toBeNull();
    expect(lastRoad.parse(kept(road, { app: '0.0.1' }), 'me')).toBeNull();
  });

  it('is none when there is no road in it', () => {
    for (const raw of [null, '', '{', kept(undefined), kept({}), kept({ courses: [] }), kept({ courses: [{ ...courses[0], map: null }] })]) {
      expect(lastRoad.parse(raw, 'me')).toBeNull();
    }
  });
});
