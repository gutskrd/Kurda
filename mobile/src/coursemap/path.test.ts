import { describe, expect, it } from 'vitest';
import { UNIT_TONES, lessonPath } from '@kurda/shared';
import { contrastRatio } from '../a11y/contrast';
import { interpolate } from '../i18n/format';
import { LOCALES, TRANSLATIONS, type TranslationKey } from '../i18n/translations';
import { PALETTES } from '../theme/palette';
import { REST, TONES, TRACK, awayFrom, barAt, barOf, centredOffset, firstCourse, levelWords, mix, restingOffset, stopLabel } from './path';
import type { CourseEntry } from './node';
import type { CourseMap, SkillNode } from './types';

const lesson = (id: string, completed = false) => ({ lessonId: id, position: 1, title: `Lesson ${id}`, completed });

const skill = (over: Partial<SkillNode> = {}): SkillNode => ({
  skillId: 's',
  level: 1,
  title: 'Silav',
  state: 'unlocked',
  strength: 0,
  hasGrammar: false,
  firstLessonId: 'l1',
  lessons: [lesson('l1'), lesson('l2')],
  ...over,
});

const map = (id: string, skills: SkillNode[]): CourseMap => ({ course: { id, title: `Course ${id}` }, units: [{ unitId: `${id}-u`, title: 'Basics', skills }] });

/** The label as an English screen-reader user hears it. */
function say(label: ReturnType<typeof stopLabel>): string {
  const en = TRANSLATIONS.en;
  return interpolate(en[label.words.key], { ...label.words.params, ...(label.state ? { state: en[label.state] } : {}) });
}

describe('unit colours', () => {
  it('has every tone the path hands out, in both schemes', () => {
    for (const scheme of ['dark', 'light'] as const) for (const tone of UNIT_TONES) expect(TONES[scheme][tone], `${scheme} ${tone}`).toBeDefined();
  });

  it('keeps every word on a unit’s colour, and the colour as words, readable (WCAG AA)', () => {
    for (const scheme of ['dark', 'light'] as const) {
      const page = PALETTES[scheme].background;
      const card = PALETTES[scheme].surfaceRaised;
      for (const tone of UNIT_TONES) {
        const c = TONES[scheme][tone];
        expect(contrastRatio(c.ink, c.fill), `${scheme} ${tone} ink on fill`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.text, card), `${scheme} ${tone} text on a sheet`).toBeGreaterThanOrEqual(4.5);
        // A finished stop stands out from the page as a shape.
        expect(contrastRatio(c.fill, page), `${scheme} ${tone} fill on the page`).toBeGreaterThanOrEqual(3);
      }
      // A locked stop's grey still shows its padlock.
      expect(contrastRatio(REST[scheme].ink, REST[scheme].fill), `${scheme} rest`).toBeGreaterThanOrEqual(3);
    }
  });

  it('fades a colour toward another', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mix('#7fcf9f', '#262a31', 0)).toBe('#7fcf9f');
    expect(mix('#7fcf9f', '#262a31', 1)).toBe('#262a31');
  });
});

describe('what a stop says', () => {
  it('names the skill, says where it stands, and counts its lessons', () => {
    const path = lessonPath(
      map('c', [
        skill({ skillId: 'a', title: 'Silav', state: 'gold', lessons: [lesson('1', true), lesson('2', true)] }),
        skill({ skillId: 'b', title: 'Malbat', lessons: [lesson('3', true), lesson('4'), lesson('5'), lesson('6')] }),
        skill({ skillId: 'c', title: 'Hejmar', state: 'locked', lessons: [lesson('7')] }),
      ]),
      { due: 4 },
    );
    const said = path.units[0]!.stops.map((p) => say(stopLabel(p.stop, { number: 1, title: 'Basics' })));
    expect(said).toEqual([
      // With a star, the current round instead of lessons done.
      'Silav, done, and strong, round 2 of 3, 0 of 2 lessons',
      'Review, words ready: 4',
      'Malbat, you are here, 1 of 4 lessons done',
      'Hejmar, locked, 0 of 1 lessons done',
      'Chapter 1 trophy, not earned yet',
    ]);
  });

  it('says the round a topic is in, and when all three are played', () => {
    const played = (times: number[]) => skill({ skillId: `p${times.join('')}`, state: 'gold', lessons: times.map((t, i) => ({ ...lesson(`${i}`, true), times: t })) });
    const path = lessonPath(map('c', [played([2, 2, 1, 2]), played([3, 3, 3, 3])]));
    expect(path.units[0]!.stops.slice(0, 2).map((p) => say(stopLabel(p.stop, { number: 1, title: 'Basics' })))).toEqual([
      // Three of four lessons replayed: round two, three pieces filled.
      'Silav, done, and strong, round 2 of 3, 3 of 4 lessons',
      'Silav, done, and strong, all 3 rounds done',
    ]);
  });

  it('says a skill with no lessons yet without counting them', () => {
    const path = lessonPath(map('c', [skill({ lessons: [], state: 'decayed' })]));
    expect(say(stopLabel(path.units[0]!.stops[0]!.stop, { number: 1, title: 'Basics' }))).toBe('Silav, done, ready for a refresh');
  });

  it('has every word of the path in every language', () => {
    const keys = (Object.keys(TRANSLATIONS.en) as TranslationKey[]).filter((k) => k.startsWith('coursemap.path.'));
    expect(keys.length).toBeGreaterThan(30);
    for (const locale of LOCALES) {
      for (const key of keys) {
        const copy = TRANSLATIONS[locale][key];
        expect(copy, `${locale} ${key}`).toBeTruthy();
        // Placeholders match across languages.
        const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
        expect(holes(copy), `${locale} ${key}`).toEqual(holes(TRANSLATIONS.en[key]));
      }
    }
  });
});

describe('a topic’s bar', () => {
  it('shows the round being played, and the whole bar once all three are', () => {
    const path = lessonPath(
      map('c', [
        skill({ skillId: 'a', state: 'gold', lessons: [{ ...lesson('1', true), times: 2 }, { ...lesson('2', true), times: 1 }] }),
        skill({ skillId: 'b', state: 'gold', lessons: [{ ...lesson('3', true), times: 3 }, { ...lesson('4', true), times: 5 }] }),
        skill({ skillId: 'c', lessons: [lesson('5', true), lesson('6'), lesson('7')] }),
      ]),
    );
    const [a, b, c, end] = path.units[0]!.stops.map((p) => p.stop);
    expect(barOf(a!)).toEqual({ of: 2, filled: 1, whole: false });
    expect(barOf(b!)).toEqual({ of: 2, filled: 2, whole: true });
    expect(barOf(c!)).toEqual({ of: 3, filled: 1, whole: false });
    // The end of the unit has no bar.
    expect(barOf(end!)).toBeNull();
    // And as it stood before a lesson.
    expect(barAt({ lessonsTotal: 4 }, { rounds: 1, pieces: 3 })).toEqual({ of: 4, filled: 3, whole: false });
    expect(barAt({ lessonsTotal: 4 }, { rounds: 3, pieces: 0 })).toEqual({ of: 4, filled: 4, whole: true });
  });

  it('draws the bar’s track so it shows on the page by day and by evening', () => {
    expect(contrastRatio(TRACK.light, PALETTES.light.background)).toBeGreaterThan(1.2);
    expect(TRACK.dark).toBe(REST.dark.fill);
  });
});

describe('a section’s level', () => {
  it('is called by the app’s own names for its levels, never by a CEFR letter', () => {
    expect(levelWords('A1')).toEqual({ name: 'level.name.1', hint: 'level.hint.1' });
    expect(levelWords('B1')).toEqual({ name: 'level.name.3', hint: 'level.hint.3' });
    expect(TRANSLATIONS.en[levelWords('A2')!.name]).toBe('Beginner');
    // A level past the ladder, or none, leaves the section its number alone.
    expect(levelWords('C2')).toBeNull();
    expect(levelWords(null)).toBeNull();
  });
});

describe('which course the path opens on', () => {
  const entry = (m: CourseMap | null, id = m?.course.id ?? 'x'): CourseEntry => ({ course: { id, title: `Course ${id}` }, map: m });

  it('opens on a course already begun, over one not yet started', () => {
    const fresh = map('a', [skill()]);
    const begun = map('b', [skill({ skillId: 'b1', state: 'completed', lessons: [lesson('1', true)] }), skill({ skillId: 'b2' })]);
    expect(firstCourse([entry(fresh), entry(begun)])).toBe('b');
  });

  it('opens on the first with something to do, and never on one whose map failed', () => {
    const done = map('a', [skill({ state: 'completed', lessons: [lesson('1', true)] })]);
    const fresh = map('b', [skill()]);
    expect(firstCourse([entry(null, 'z'), entry(done), entry(fresh)])).toBe('b');
    expect(firstCourse([entry(null, 'z'), entry(done)])).toBe('a');
    // A course whose map failed is still listed and chosen when it is the only one.
    expect(firstCourse([entry(null, 'z')])).toBe('z');
    expect(firstCourse([])).toBeNull();
  });
});

describe('finding the current skill on the screen', () => {
  it('scrolls a point to the middle of what the tab bar leaves', () => {
    expect(centredOffset(1200, 844, 100)).toBe(1200 - 372);
    // Never above the top of the page.
    expect(centredOffset(100, 844, 100)).toBe(0);
  });

  it('rests with the bubble clear of the pinned unit, and never on half a banner', () => {
    const unit = { top: 1000, bannerBottom: 1132, banner: true };
    // A tall phone, far down the unit: centred.
    expect(restingOffset(1800, 844, 100, 126, unit)).toBe(1800 - 372);
    // A short one: a little lower, 126 of the pinned unit and 120 of the bubble with a gap between.
    expect(restingOffset(1800, 440, 100, 126, unit)).toBe(1800 - 120 - 126 - 16);
    // The unit's first stop: its own banner stays where there is no room to go past it, else goes under the pinned one.
    expect(restingOffset(1250, 240, 100, 126, unit)).toBe(992);
    expect(restingOffset(1274, 640, 100, 126, unit)).toBe(1007);
    // Close above the banner stand the road's tools: the page goes on past them, or stays where they are whole.
    expect(restingOffset(1350, 844, 100, 126, unit)).toBe(992);
    expect(restingOffset(1290, 844, 100, 126, unit)).toBe(1290 - 372);
  });

  it('never leaves a later unit’s divider half under the pinned unit', () => {
    const unit = { top: 1000, bannerBottom: 1084, banner: false };
    // Its first stop: the divider is under the pinned unit, which has taken its name.
    expect(restingOffset(1217, 640, 100, 126, unit)).toBe(959);
    // On a tall phone there is room to see it whole.
    expect(restingOffset(1217, 844, 100, 126, unit)).toBe(1217 - 372);
    // A taller pinned unit, as large letters make it, asks for more.
    expect(restingOffset(1240, 844, 100, 160, unit)).toBe(925);
  });

  it('says which way the current skill went once it is well off the screen', () => {
    expect(awayFrom(500, 0, 844, 100)).toBeNull();
    expect(awayFrom(500, 520, 844, 100)).toBeNull();
    expect(awayFrom(500, 600, 844, 100)).toBe('up');
    expect(awayFrom(1000, 0, 844, 100)).toBe('down');
  });
});
