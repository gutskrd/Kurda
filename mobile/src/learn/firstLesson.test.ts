import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../api/client';
import type { CourseMap } from '../coursemap/types';
import { holdLink, takeHeldLink } from '../navigation/heldLink';
import { firstLessonPath, lookUpFirstLesson, openFirstLessonNext, takeFirstLesson, takeLookUp } from './firstLesson';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));

const SESSION = '/lessons/l0/session?hearts=1&checks=1';
const MAP = {
  course: { id: 'kmr', title: 'Road' },
  units: [{ unitId: 'u1', title: 'Hello', skills: [{ skillId: 's0', level: 1, title: 'Hello', state: 'unlocked', strength: 0, hasGrammar: false, firstLessonId: 'l0' }] }],
} as unknown as CourseMap;

/** A server that knows one course, and notes what it is asked and what is asked ahead. */
function server() {
  const asked: string[] = [];
  const ahead: string[] = [];
  const client = {
    get: async (path: string) => {
      asked.push(path);
      return { ok: true, data: path === '/courses' ? { courses: [{ id: 'kmr', title: 'Road', dialect: 'kmr' }] } : MAP };
    },
    askAhead: async (paths: readonly string[]) => void ahead.push(...paths),
  } as unknown as ApiClient;
  return { client, asked, ahead };
}
const settled = () => new Promise((done) => setTimeout(done));

beforeEach(openFirstLessonNext);
afterEach(() => {
  takeFirstLesson();
  takeHeldLink();
  vi.useRealTimers();
});

describe('a new account’s first lesson', () => {
  it('is looked up and asked for while the screens are built, and then opens at its own address', async () => {
    const { client, asked, ahead } = server();
    lookUpFirstLesson(client, null);
    lookUpFirstLesson(client, null);
    await settled();
    expect(asked).toEqual(['/courses', '/courses/kmr/map']);
    expect(ahead).toEqual([SESSION]);
    expect(firstLessonPath()).toBe('/app/learn/lesson/l0?courseId=kmr');
    expect(takeLookUp()).toBeNull();
  });

  it('opens on the page that finds it while it is still being looked up, which is handed the search', async () => {
    const { client, asked } = server();
    lookUpFirstLesson(client, null);
    expect(firstLessonPath()).toBe('/app/learn/next');
    expect((await takeLookUp())?.step).toMatchObject({ lessonId: 'l0', courseId: 'kmr' });
    expect(asked).toHaveLength(2);
    expect(takeLookUp()).toBeNull();
  });

  it('is not looked up where something else opens: a link, the road of one who knows some Kurdish, or nothing', () => {
    const { client, asked } = server();
    lookUpFirstLesson(client, { road: { level: 'some' } });
    holdLink('hevalo://app/games?code=ABC234', ['hevalo://']);
    lookUpFirstLesson(client, null);
    takeHeldLink();
    takeFirstLesson();
    lookUpFirstLesson(client, null);
    expect(asked).toEqual([]);
    expect(firstLessonPath()).toBe('/app/learn/next');
  });

  it('is looked up anew once a search has grown old', () => {
    vi.useFakeTimers();
    lookUpFirstLesson(server().client, null);
    vi.advanceTimersByTime(20_000);
    expect(takeLookUp()).toBeNull();
  });
});
