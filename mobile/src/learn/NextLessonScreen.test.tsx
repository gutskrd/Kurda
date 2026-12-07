// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('expo-audio', () => import('../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../recording/testing/fakeMic'));
vi.mock('../lesson/useRecorder', () => import('../lesson/useRecorder.native'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import type { CourseMap } from '../coursemap/types';
import { NextLessonScreen } from './NextLessonScreen';

patchReactNativeWeb({ reduceMotion: true });
const ADULT = { ...testAuth.user };
afterEach(() => {
  cleanup();
  testAuth.user = { ...ADULT };
  navigation.replace.mockClear();
});

const map = (states: Array<'unlocked' | 'completed' | 'locked'>): CourseMap => ({
  course: { id: 'kmr', title: 'The Kurmanji Road' },
  units: [
    {
      unitId: 'u1',
      title: 'Hello',
      skills: states.map((state, i) => ({ skillId: `s${i}`, level: 1, title: `Skill ${i}`, state, strength: 0, hasGrammar: false, firstLessonId: state === 'locked' ? null : `l${i}` })),
    },
  ],
});

function open(routes: Parameters<typeof fakeClient>[0]) {
  testAuth.client = fakeClient(routes);
  const onLesson = vi.fn();
  const onLearn = vi.fn();
  renderWithProviders(<NextLessonScreen onLesson={onLesson} onLearn={onLearn} />);
  return { onLesson, onLearn };
}

const COURSES = { 'GET /courses': ok({ courses: [{ id: 'kmr', title: 'The Kurmanji Road', dialect: 'kmr' }] }) };

describe('your next lesson', () => {
  it('opens the lesson Learn’s card would start, with its course', async () => {
    const { onLesson, onLearn } = open({ ...COURSES, 'GET /courses/kmr/map': ok(map(['unlocked', 'locked'])) });
    await waitFor(() => expect(onLesson).toHaveBeenCalledWith('l0', 'kmr'));
    expect(onLearn).not.toHaveBeenCalled();
  });

  it('says the next lesson could not be found when the courses cannot be read, and looks again on Try again', async () => {
    const routes: Parameters<typeof fakeClient>[0] = { 'GET /courses': fail({ kind: 'network', status: 0 }) };
    const { onLesson, onLearn } = open(routes);
    expect(await screen.findByText('Couldn’t find your next lesson')).toBeTruthy();
    expect(onLearn).not.toHaveBeenCalled();
    Object.assign(routes, COURSES, { 'GET /courses/kmr/map': ok(map(['unlocked', 'locked'])) });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(onLesson).toHaveBeenCalledWith('l0', 'kmr'));
  });

  it('leaves for Learn from the note with Back', async () => {
    const { onLearn } = open({ ...COURSES, 'GET /courses/kmr/map': fail({ kind: 'network', status: 0 }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }));
    expect(onLearn).toHaveBeenCalledTimes(1);
  });

  it('offers a way out while it looks', () => {
    // The courses never answer, so only the frame and its ✕ are there.
    const { onLearn } = open({ 'GET /courses': () => new Promise(() => undefined) });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onLearn).toHaveBeenCalledTimes(1);
  });

  it('goes to Learn when everything open is finished', async () => {
    const { onLesson, onLearn } = open({ ...COURSES, 'GET /courses/kmr/map': ok(map(['completed', 'completed'])) });
    await waitFor(() => expect(onLearn).toHaveBeenCalledTimes(1));
    expect(onLesson).not.toHaveBeenCalled();
  });

  it('takes a child with everything finished to practice, since a child’s home holds no review', async () => {
    testAuth.user = { ...ADULT, kind: 'child' };
    const { onLesson, onLearn } = open({ ...COURSES, 'GET /courses/kmr/map': ok(map(['completed', 'completed'])) });
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('PracticeHub'));
    expect(onLearn).not.toHaveBeenCalled();
    expect(onLesson).not.toHaveBeenCalled();
  });
});
