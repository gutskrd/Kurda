import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  defaultVariety,
  rememberCourseDialect,
  rememberRoadDialect,
  rememberVariety,
  rememberedEnglish,
  rememberedSolo,
  rememberedTextSize,
  resetSessionVariety,
  showEnglishFor,
  shownVariety,
  soloCountFor,
} from './prefs';

afterEach(() => {
  localStorage.clear();
  resetSessionVariety();
  vi.restoreAllMocks();
});

describe('the variety Stories opens on', () => {
  it('is the course the learner is on, first', () => {
    rememberCourseDialect('sorani');
    localStorage.setItem('hevalo.stories.variety', 'kurmanci');
    expect(defaultVariety('en')).toBe('sorani');
    // A course spelled the course's way is read as its variety.
    rememberCourseDialect('kurmanji');
    expect(defaultVariety('ckb')).toBe('kurmanci');
  });

  it('is Soranî for a Soranî interface, without a course', () => {
    localStorage.setItem('hevalo.stories.variety', 'kurmanci');
    expect(defaultVariety('ckb')).toBe('sorani');
  });

  it('is the last choice next, then Kurmancî', () => {
    expect(defaultVariety('en')).toBe('kurmanci');
    localStorage.setItem('hevalo.stories.variety', 'sorani');
    expect(defaultVariety('de')).toBe('sorani');
  });

  it('is the Kurdish chosen for the road before the course, since Soranî learners walk the Kurmancî road for now', () => {
    rememberCourseDialect('kurmanji');
    rememberRoadDialect('ckb');
    expect(defaultVariety('en')).toBe('sorani');
    expect(shownVariety('en')).toBe('sorani');
    // Not sure forgets the choice, and the course counts again.
    rememberRoadDialect('unsure');
    expect(defaultVariety('ckb')).toBe('kurmanci');
  });

  it('keeps a choice made in this tab', () => {
    rememberCourseDialect('kurmanji');
    rememberVariety('sorani');
    expect(defaultVariety('en')).toBe('sorani');
  });

  it('works on a device that remembers nothing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => rememberVariety('sorani')).not.toThrow();
    resetSessionVariety();
    expect(defaultVariety('en')).toBe('kurmanci');
    expect(rememberedTextSize()).toBe(1);
    expect(rememberedSolo()).toEqual({ questionCount: null, timerSeconds: 0, textDuring: 'visible' });
  });
});

describe('the variety the stories show', () => {
  it('is the one chosen last on this device, whatever the course or the interface', () => {
    rememberCourseDialect('sorani');
    localStorage.setItem('hevalo.stories.variety', 'kurmanci');
    expect(shownVariety('ckb')).toBe('kurmanci');
    localStorage.setItem('hevalo.stories.variety', 'sorani');
    expect(shownVariety('en')).toBe('sorani');
  });

  it('is Soranî for a Soranî interface before any choice, and Kurmancî otherwise, the course aside', () => {
    rememberCourseDialect('sorani');
    expect(shownVariety('ckb')).toBe('sorani');
    expect(shownVariety('en')).toBe('kurmanci');
    expect(shownVariety('ar')).toBe('kurmanci');
  });

  it('follows a choice made in this tab, on a device that remembers nothing too', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(shownVariety('en')).toBe('kurmanci');
    rememberVariety('sorani');
    expect(shownVariety('en')).toBe('sorani');
  });
});

describe('reading and quiz preferences', () => {
  it('ignores a text size it does not know', () => {
    localStorage.setItem('hevalo.stories.textSize', '9');
    expect(rememberedTextSize()).toBe(1);
    localStorage.setItem('hevalo.stories.textSize', '0');
    expect(rememberedTextSize()).toBe(0);
  });

  it('shows English under level-1 questions until the reader chooses', () => {
    expect(rememberedEnglish()).toBeNull();
    expect(showEnglishFor(1, null)).toBe(true);
    expect(showEnglishFor(2, null)).toBe(false);
    expect(showEnglishFor(1, false)).toBe(false);
    expect(showEnglishFor(3, true)).toBe(true);
  });

  it('uses a remembered count only where the length offers it', () => {
    expect(soloCountFor('short', 10)).toBe(3);
    expect(soloCountFor('long', 10)).toBe(10);
    expect(soloCountFor('medium', null)).toBe(5);
  });

  it('drops remembered quiz settings that are not presets', () => {
    localStorage.setItem('hevalo.stories.quiz', JSON.stringify({ questionCount: 5, timerSeconds: 45, textDuring: 'maybe' }));
    expect(rememberedSolo()).toEqual({ questionCount: 5, timerSeconds: 0, textDuring: 'visible' });
  });
});
