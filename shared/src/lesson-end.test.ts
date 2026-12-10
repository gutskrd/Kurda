import { describe, expect, it } from 'vitest';
import { afterResults, resultsLine, resultsOutcome, sittingClock, sittingPace, streakMood, streakSpeech } from './lesson-end.js';

describe('sittingClock', () => {
  it('is minutes and whole seconds', () => {
    expect(sittingClock(112_400)).toEqual({ minutes: 1, seconds: 52 });
    expect(sittingClock(59_999)).toEqual({ minutes: 0, seconds: 59 });
    expect(sittingClock(3_725_000)).toEqual({ minutes: 62, seconds: 5 });
  });

  it('never runs backwards', () => {
    expect(sittingClock(-500)).toEqual({ minutes: 0, seconds: 0 });
  });
});

describe('sittingPace', () => {
  it('is quick at ten seconds an answer or less', () => {
    expect(sittingPace(100_000, 10)).toBe('quick');
    expect(sittingPace(100_001, 10)).toBe('steady');
  });

  it('needs a few answers before calling anything quick', () => {
    expect(sittingPace(4_000, 2)).toBe('steady');
    expect(sittingPace(4_000, 0)).toBe('steady');
  });
});

describe('streakMood', () => {
  it('starts a run on the first day ever', () => {
    expect(streakMood({ current: 1, longest: 1, daysLearned: 1 })).toBe('start');
  });

  it('welcomes back somebody who has learned before', () => {
    expect(streakMood({ current: 1, longest: 6, daysLearned: 20 })).toBe('comeback');
    expect(streakMood({ current: 1, longest: 1, daysLearned: 3 })).toBe('comeback');
    expect(streakMood({ current: 1, longest: 4 })).toBe('comeback');
  });

  it('does not guess a comeback when nothing says so', () => {
    expect(streakMood({ current: 1, longest: 1 })).toBe('start');
  });

  it('names the longest run yet, and any other day as another day', () => {
    expect(streakMood({ current: 9, longest: 9 })).toBe('best');
    expect(streakMood({ current: 4, longest: 12 })).toBe('ordinary');
  });
});

describe('streakSpeech', () => {
  it('takes turns between the two lines from one day to the next', () => {
    expect(streakSpeech({ current: 4, longest: 12 })).toEqual({ mood: 'ordinary', line: 0 });
    expect(streakSpeech({ current: 5, longest: 12 })).toEqual({ mood: 'ordinary', line: 1 });
  });
});

describe('afterResults', () => {
  it('is the streak first, then the quests, each only when there is something to show', () => {
    expect(afterResults({ streakKept: true, questsMoved: true })).toEqual(['streak', 'quests']);
    expect(afterResults({ streakKept: false, questsMoved: true })).toEqual(['quests']);
    expect(afterResults({ streakKept: true, questsMoved: false })).toEqual(['streak']);
    expect(afterResults({ streakKept: false, questsMoved: false })).toEqual([]);
  });

  it('puts the phone’s question about notifications last, and only where it is due', () => {
    expect(afterResults({ streakKept: true, questsMoved: true, remindersDue: true })).toEqual(['streak', 'quests', 'reminders']);
    expect(afterResults({ streakKept: false, questsMoved: false, remindersDue: true })).toEqual(['reminders']);
    expect(afterResults({ streakKept: true, questsMoved: false, remindersDue: false })).toEqual(['streak']);
  });

  it('offers a guest to save their progress after the lesson’s own moments and before any question', () => {
    expect(afterResults({ streakKept: true, questsMoved: true, saveDue: true, remindersDue: true })).toEqual(['streak', 'quests', 'save', 'reminders']);
    expect(afterResults({ streakKept: false, questsMoved: false, saveDue: true })).toEqual(['save']);
    expect(afterResults({ streakKept: true, questsMoved: false, saveDue: false })).toEqual(['streak']);
  });

  it('puts the potion a flawless lesson earned first, on its own screen', () => {
    expect(afterResults({ potionEarned: true, streakKept: true, questsMoved: true })).toEqual(['potion', 'streak', 'quests']);
    expect(afterResults({ potionEarned: true, streakKept: false, questsMoved: false, remindersDue: true })).toEqual(['potion', 'reminders']);
    expect(afterResults({ potionEarned: false, streakKept: false, questsMoved: false })).toEqual([]);
  });
});

describe('resultsOutcome', () => {
  it('is perfect when nothing was missed, great unless the grade asks for practice, else done', () => {
    expect(resultsOutcome({ perfect: true, accuracy: 1 })).toBe('perfect');
    expect(resultsOutcome({ perfect: false, accuracy: 0.95 })).toBe('great');
    expect(resultsOutcome({ perfect: false, accuracy: 0.75 })).toBe('great');
    expect(resultsOutcome({ perfect: false, accuracy: 0.4 })).toBe('done');
  });
});

describe('resultsLine', () => {
  const items = [
    { newWords: [{ ku: 'Silav' }, { ku: 'spas' }] },
    { newWords: [{ ku: 'silav ' }] },
    {},
    { newWords: [{ ku: 'xatirê te' }] },
  ];

  it('counts the words a lesson brings in on its first finish, each once', () => {
    expect(resultsLine({ lesson: true, firstCompletion: true, outcome: 'great', exercises: items })).toEqual({ line: 'newWords', count: 3 });
    expect(resultsLine({ lesson: true, firstCompletion: true, outcome: 'perfect', exercises: items })).toEqual({ line: 'newWords', count: 3 });
  });

  it('calls nothing new on a replay or a review, and says a perfect one was right first time', () => {
    expect(resultsLine({ lesson: true, firstCompletion: false, outcome: 'perfect', exercises: items })).toEqual({ line: 'perfect' });
    expect(resultsLine({ lesson: false, firstCompletion: false, outcome: 'perfect', exercises: items })).toEqual({ line: 'perfect' });
    expect(resultsLine({ lesson: true, firstCompletion: false, outcome: 'great', exercises: items })).toBeNull();
  });

  it('says nothing after a lesson with no new words that was not perfect', () => {
    expect(resultsLine({ lesson: true, firstCompletion: true, outcome: 'done', exercises: [{}, { newWords: [] }] })).toBeNull();
    expect(resultsLine({ lesson: true, firstCompletion: true, outcome: 'perfect', exercises: [] })).toEqual({ line: 'perfect' });
  });
});
