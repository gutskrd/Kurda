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
  it('is nothing after a lesson that finished no chapter, kept no streak and has nothing to ask', () => {
    expect(afterResults({ streakKept: false })).toEqual([]);
    expect(afterResults({ streakKept: true })).toEqual(['streak']);
  });

  it('puts a finished chapter before the streak', () => {
    expect(afterResults({ chapterDone: true, streakKept: true })).toEqual(['chapter', 'streak']);
  });

  it('asks one question at most, after the lesson’s own moments, the guest’s offer first', () => {
    expect(afterResults({ streakKept: true, saveDue: true, remindersDue: true })).toEqual(['streak', 'save']);
    expect(afterResults({ streakKept: true, remindersDue: true })).toEqual(['streak', 'reminders']);
    expect(afterResults({ streakKept: false, saveDue: true, remindersDue: true })).toEqual(['save']);
    expect(afterResults({ streakKept: false, remindersDue: true })).toEqual(['reminders']);
  });

  it('never opens more than two pages, so a question waits for a lesson with room', () => {
    expect(afterResults({ chapterDone: true, streakKept: true, saveDue: true, remindersDue: true })).toEqual(['chapter', 'streak']);
    expect(afterResults({ chapterDone: true, streakKept: false, remindersDue: true })).toEqual(['chapter', 'reminders']);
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
