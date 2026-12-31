import { afterEach, describe, expect, it } from 'vitest';
import { TOPIC_STARS, type LessonPath, type PathChanges, type SkillStop } from '@kurda/shared';
import { STEP, barNow, drawnAs, finishedKeys, readSnapshot, readStamps, waxNow, writeSnapshot, writeStamps, type ReturnMoment } from './pathVisits';
import type { SkillNode } from './types';

const topic = (key: string, over: Partial<SkillStop<SkillNode>> = {}): SkillStop<SkillNode> => ({
  kind: 'skill',
  key,
  skill: { skillId: key, level: 1, title: key, state: 'unlocked', strength: 0, hasGrammar: false, firstLessonId: null, lessons: [] },
  number: 1,
  state: 'done',
  finish: 'strong',
  lessonsDone: 4,
  lessonsTotal: 4,
  rounds: 1,
  pieces: 0,
  launch: null,
  launchKind: null,
  after: null,
  ...over,
});

const moment = (step: number, changes: Partial<PathChanges>, prev: ReturnMoment['ret']['prev'] = {}): ReturnMoment => ({
  ret: { changes: { ring: [], finished: [], opened: [], current: null, ...changes }, prev, from: null },
  step,
});

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe('what the path keeps between visits', () => {
  it('reads back the path as last drawn, per course, and nothing from a broken or missing one', () => {
    writeSnapshot('c1', { a: { state: 'done', done: 3 } });
    expect(readSnapshot('c1')).toEqual({ a: { state: 'done', done: 3 } });
    expect(readSnapshot('c2')).toBeNull();
    sessionStorage.setItem('hevalo:path:c3', '{not json');
    expect(readSnapshot('c3')).toBeNull();
  });

  it('reads back the stamped stops, keeping only their keys', () => {
    writeStamps('c1', new Set(['a', 'b']));
    expect(readStamps('c1')).toEqual(new Set(['a', 'b']));
    localStorage.setItem('hevalo:stamped:c2', JSON.stringify(['a', 7, null]));
    expect(readStamps('c2')).toEqual(new Set(['a']));
    expect(readStamps('c3')).toBeNull();
  });

  it('lists the finished topics on the road, and no other stop', () => {
    const path = {
      units: [{ stops: [{ stop: topic('a') }, { stop: topic('b', { state: 'current' }) }, { stop: { kind: 'review', key: 'r', due: 3 } }] }, { stops: [{ stop: topic('c') }] }],
    } as unknown as LessonPath<SkillNode>;
    expect(finishedKeys(path)).toEqual(['a', 'c']);
  });
});

describe('a stop during a return', () => {
  it('looks as it was until its moment: a finished one until the finish, an opened one locked until it opens', () => {
    const done = topic('a');
    const opened = topic('b', { state: 'available', finish: null });
    const prev = { a: { state: 'current' as const, done: 3 }, b: { state: 'locked' as const, done: 0 } };
    const early = moment(STEP.fill, { finished: ['a'], opened: ['b'] }, prev);
    expect(drawnAs(done, early)).toMatchObject({ state: 'current', finish: null });
    expect(drawnAs(opened, early)).toMatchObject({ state: 'locked', finish: null });
    const later = moment(STEP.open, { finished: ['a'], opened: ['b'] }, prev);
    expect(drawnAs(done, later)).toBe(done);
    expect(drawnAs(opened, later)).toBe(opened);
    expect(drawnAs(done, null)).toBe(done);
  });

  it('fills a bar from where it was, whole and gold for a round made whole, then on to the next round', () => {
    const stop = topic('a', { rounds: 1, pieces: 0, lessonsTotal: 4 });
    const ring = [{ key: 'a', of: 4, from: { rounds: 0, pieces: 3 }, to: { rounds: 1, pieces: 0 } }];
    expect(barNow(stop, null)).toEqual({ filled: 0, whole: false });
    expect(barNow(stop, moment(0, { ring }))).toEqual({ filled: 3, whole: false });
    expect(barNow(stop, moment(STEP.fill, { ring }))).toEqual({ filled: 4, whole: false, from: 3 });
    expect(barNow(stop, moment(STEP.finish, { ring }))).toEqual({ filled: 4, whole: true, from: 3 });
    expect(barNow(stop, moment(STEP.next, { ring }))).toEqual({ filled: 0, whole: false, from: 3 });
  });

  it('presses a new apple into a sealed topic at its finish, gilding it with the third', () => {
    const stop = topic('a', { rounds: TOPIC_STARS });
    const ring = [{ key: 'a', of: 4, from: { rounds: TOPIC_STARS - 1, pieces: 3 }, to: { rounds: TOPIC_STARS, pieces: 0 } }];
    expect(waxNow(stop, moment(STEP.fill, { ring }), new Set(), false)).toEqual({ apples: TOPIC_STARS - 1, from: null, warming: false });
    expect(waxNow(stop, moment(STEP.finish, { ring }), new Set(), false)).toEqual({ apples: TOPIC_STARS, from: TOPIC_STARS - 1, warming: true });
    expect(waxNow(stop, moment(STEP.finish, { ring }), new Set(), true)).toEqual({ apples: TOPIC_STARS, from: TOPIC_STARS - 1, warming: false });
  });

  it('gilds a seal stamped on this visit once it has every apple, and otherwise shows its apples as they are', () => {
    expect(waxNow(topic('a', { rounds: TOPIC_STARS }), null, new Set(['a']), false)).toEqual({ apples: TOPIC_STARS, from: null, warming: true });
    expect(waxNow(topic('a', { rounds: 1 }), null, new Set(['a']), false)).toEqual({ apples: 1, from: null, warming: false });
    expect(waxNow(topic('a', { rounds: TOPIC_STARS + 2 }), null, new Set(), false)).toEqual({ apples: TOPIC_STARS, from: null, warming: false });
  });
});
