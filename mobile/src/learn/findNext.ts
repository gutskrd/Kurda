import type { ApiClient } from '../api/client';
import type { ApiError } from '../api/types';
import type { CourseMap, CourseSummary } from '../coursemap/types';
import { nextStep, type NextStep } from './next';

/** What comes next (learn/next.ts), or why it could not be told. Neither where there is no course at all. */
export interface Found {
  step: NextStep | null;
  error: ApiError | null;
}

/** Reads the courses and their maps for the next step. A map that cannot be read counts only when no other has one. */
export async function findNext(client: ApiClient): Promise<Found> {
  const list = await client.get<{ courses: CourseSummary[] }>('/courses');
  if (!list.ok) return { step: null, error: list.error };
  const maps = await Promise.all(list.data.courses.map((c) => client.get<CourseMap>(`/courses/${c.id}/map`)));
  const step = nextStep(
    list.data.courses.map((course, i) => {
      const map = maps[i]!;
      return { course, map: map.ok ? map.data : null };
    }),
  );
  const unread = maps.find((m) => !m.ok);
  return { step, error: !step && unread && !unread.ok ? unread.error : null };
}
