import { lastSeen } from '../api/lastSeen';
import type { CourseEntry } from '../coursemap/node';

/** The lesson road as Learn last drew it, and the review that stood on it. */
export interface Road {
  courses: CourseEntry[];
  due: number;
  openReview: string | null;
}

const isEntry = (x: Partial<CourseEntry> | null): boolean => typeof x?.course?.id === 'string' && Array.isArray(x.map?.units);

/** Learn opens on it, so that the road stands there at once and with no connection at all. */
export const lastRoad = lastSeen<Road>('hevalo_road_last_v1', (kept) => {
  const road = kept as Partial<Road>;
  if (!Array.isArray(road.courses) || road.courses.length === 0 || !road.courses.every(isEntry)) return null;
  return { courses: road.courses, due: road.due ?? 0, openReview: road.openReview ?? null };
});
