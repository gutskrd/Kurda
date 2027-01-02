// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
/** Whether each character on the road was last told that it can be seen, by who it is and how much of them is drawn. */
const told = vi.hoisted(() => new Map<string, boolean | undefined>());
vi.mock('../characters/SpeakingCharacter', () => ({
  SpeakingCharacter: ({ speaker, crop, inSight }: { speaker: string; crop: string; inSight?: boolean }) => {
    told.set(crop === 'full' ? `${speaker} by the sign` : speaker, inSight);
    return null;
  },
}));
import { cleanup } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { LessonPath } from './LessonPath';
import type { CourseMap, SkillNode } from './types';

afterEach(cleanup);

const topic = (id: string, state: SkillNode['state']): SkillNode => ({
  skillId: id,
  level: 1,
  title: id,
  state,
  strength: 0,
  hasGrammar: false,
  firstLessonId: `${id}1`,
  lessons: [1, 2, 3].map((n) => ({ lessonId: `${id}${n}`, position: n, title: `${id}${n}`, completed: false })),
});
/** Two chapters, Hevalo at the apple in the first and Hamo at his tea in the second, and Hamo by the sign at the end. */
const ROAD: CourseMap = {
  course: { id: 'c1', title: 'The road' },
  units: [
    { unitId: 'u1', title: 'One', skills: [topic('a', 'unlocked'), topic('b', 'locked')] },
    { unitId: 'u2', title: 'Two', skills: [topic('c', 'locked'), topic('d', 'locked')] },
  ],
  upcoming: { number: 3, title: 'Three', recordedBy: 'hamo' },
};

it('lets the characters further along the road, and the one at its end, rest until they are on the screen', () => {
  const near = new Set(['u1', 'u2']);
  const road = (seen: string[]) => <LessonPath map={ROAD} due={0} onFocus={() => undefined} near={near} seen={new Set(seen)} inView={seen[0]!} />;
  const { rerender } = renderWithProviders(road(['u1']));
  expect(Object.fromEntries(told)).toEqual({ hevalo: true, hamo: false, 'hamo by the sign': false });
  rerender(road(['u1', 'u2']));
  expect(Object.fromEntries(told)).toEqual({ hevalo: true, hamo: true, 'hamo by the sign': true });
  rerender(road(['u2']));
  expect(Object.fromEntries(told)).toEqual({ hevalo: false, hamo: true, 'hamo by the sign': true });
});
