import { describe, expect, it } from 'vitest';
import { homeGreetingAt, homeRow, homeStep, type HomeDay, type HomeRowDay } from './home-today.js';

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
  it('leads with the day’s lesson while it is not done, even with a chest and Zêr waiting', () => {
    expect(homeStep(day({ chests: 2, zer: true, streak: 3 }))).toEqual({ kind: 'lesson', keep: true });
  });

  it('offers a waiting chest once the lesson is done, then today’s Zêr', () => {
    expect(homeStep(day({ chests: 2, zer: true, learnedToday: true }))).toEqual({ kind: 'chest' });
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

const rowDay = (over: Partial<HomeRowDay> = {}): HomeRowDay => ({ ...day(), daysLearned: 12, young: false, hour: 10, streak: 5, ...over });

describe('the row over the wall', () => {
  it('shows someone new only the way in, with no streak or quests to count', () => {
    expect(homeRow(rowDay({ daysLearned: 0, streak: 0 }))).toEqual({ mood: 'first', step: { kind: 'lesson', keep: false }, action: true });
  });

  it('offers the lesson while today’s is not done', () => {
    expect(homeRow(rowDay())).toMatchObject({ mood: 'todo', step: { kind: 'lesson', keep: true }, action: true });
  });

  it('tints an adult’s streak of three days or more in the last six hours of the day', () => {
    expect(homeRow(rowDay({ hour: 18 })).mood).toBe('late');
    expect(homeRow(rowDay({ hour: 17 })).mood).toBe('todo');
    expect(homeRow(rowDay({ hour: 22, streak: 2 })).mood).toBe('todo');
  });

  it('never tints the day of someone not known to be an adult', () => {
    expect(homeRow(rowDay({ hour: 23, young: true })).mood).toBe('todo');
  });

  it('drops the button once today’s lesson is done unless a reward waits', () => {
    expect(homeRow(rowDay({ learnedToday: true, questsLeft: 2 }))).toMatchObject({ mood: 'learned', step: { kind: 'quests', left: 2 }, action: false });
    expect(homeRow(rowDay({ learnedToday: true, chests: 1 }))).toMatchObject({ mood: 'learned', step: { kind: 'chest' }, action: true });
  });

  it('folds away when nothing is left for the day', () => {
    expect(homeRow(rowDay({ learnedToday: true, questsLeft: 0 }))).toEqual({ mood: 'done', step: { kind: 'done' }, action: false });
  });

  it('keeps the first lesson’s way in ahead of a waiting reward', () => {
    expect(homeRow(rowDay({ daysLearned: 0, streak: 0, zer: true }))).toMatchObject({ mood: 'first', step: { kind: 'lesson', keep: false }, action: true });
  });
});
