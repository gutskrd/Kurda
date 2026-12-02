import { describe, expect, it } from 'vitest';
import { homeGreetingAt, homeStep, type HomeDay } from './home-today.js';

const day = (over: Partial<HomeDay> = {}): HomeDay => ({ chests: 0, zer: false, learnedToday: false, streak: 0, questsLeft: 3, ...over });

describe('the greeting on Home', () => {
  it('says good morning from five, good afternoon from noon, and good evening from six until five', () => {
    expect([5, 11, 12, 17, 18, 23, 0, 4].map(homeGreetingAt)).toEqual([
      'morning',
      'morning',
      'afternoon',
      'afternoon',
      'evening',
      'evening',
      'evening',
      'evening',
    ]);
  });
});

describe('the one next step on Home', () => {
  it('offers a waiting chest first, even before the day’s lesson', () => {
    expect(homeStep(day({ chests: 2, zer: true }))).toEqual({ kind: 'chest' });
  });

  it('offers today’s Zêr next, once there is no chest', () => {
    expect(homeStep(day({ zer: true, learnedToday: true }))).toEqual({ kind: 'zer' });
  });

  it('asks for a lesson to keep a streak going, or to start one', () => {
    expect(homeStep(day({ streak: 4 }))).toEqual({ kind: 'lesson', keep: true });
    expect(homeStep(day({ streak: 0 }))).toEqual({ kind: 'lesson', keep: false });
  });

  it('counts the quests still open once the day’s lesson is done', () => {
    expect(homeStep(day({ learnedToday: true, streak: 4, questsLeft: 1 }))).toEqual({ kind: 'quests', left: 1 });
  });

  it('says the day is done when nothing is left', () => {
    expect(homeStep(day({ learnedToday: true, streak: 4, questsLeft: 0 }))).toEqual({ kind: 'done' });
  });
});
