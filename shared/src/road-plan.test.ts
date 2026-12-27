import { describe, expect, it } from 'vitest';
import {
  ROAD_WHEN,
  ROAD_WHEN_HOUR,
  defaultRoadTitle,
  findsPlaceFirst,
  lessonsForGoal,
  offersJump,
  parseRoadPlan,
  roadInitial,
  roadName,
  roadTitle,
  roadTitleShown,
  roadVariety,
} from './road-plan.js';

const PLAN = { name: 'Rojda', title: null, dialect: 'kmr', for: 'family', level: 'new', goal: 20, when: 'dinner' };

describe('the learner’s own road', () => {
  it('keeps a name as typed, tidied, and refuses one that is empty, too long, hidden or a link', () => {
    expect(roadName('  Rojda   Xan ')).toBe('Rojda Xan');
    expect(roadName('Şêrîn')).toBe('Şêrîn');
    expect(roadName('ڕۆژدا')).toBe('ڕۆژدا');
    expect(roadName('a'.repeat(30))).toBe('a'.repeat(30));
    expect(roadName('a'.repeat(31))).toBeNull();
    for (const bad of ['', '   ', '123', '<b>Rojda</b>', 'www.example.org', 'https://x', '@rojda', 42, null]) expect(roadName(bad)).toBeNull();
    // what hides between letters goes, and the name around it stays
    expect(roadName('Roj​da‮')).toBe('Rojda');
    expect(roadTitle('Rêya min a Amedê')).toBe('Rêya min a Amedê');
    expect(roadTitle('x'.repeat(41))).toBeNull();
  });

  it('takes a whole plan only when every part of it holds', () => {
    expect(parseRoadPlan(PLAN)).toEqual(PLAN);
    expect(parseRoadPlan({ ...PLAN, title: '' })).toEqual(PLAN);
    expect(parseRoadPlan({ ...PLAN, title: 'Rêya Amedê' })).toEqual({ ...PLAN, title: 'Rêya Amedê' });
    for (const bad of [
      { ...PLAN, name: '' },
      { ...PLAN, title: '<i>' },
      { ...PLAN, for: 'work' },
      { ...PLAN, level: 'fluent' },
      { ...PLAN, dialect: 'zazaki' },
      { ...PLAN, when: 'noon' },
      { ...PLAN, goal: 25 },
      { ...PLAN, goal: '20' },
      [],
      null,
    ])
      expect(parseRoadPlan(bad)).toBeNull();
  });

  it('takes a plan from an app that does not ask which Kurdish, leaving the answer unsaid', () => {
    const older: Partial<typeof PLAN> = { ...PLAN };
    delete older.dialect;
    expect(parseRoadPlan(older)).toEqual({ ...PLAN, dialect: null });
    expect(parseRoadPlan({ ...PLAN, dialect: null })).toEqual({ ...PLAN, dialect: null });
    expect(parseRoadPlan({ ...PLAN, dialect: 'ckb' })).toEqual({ ...PLAN, dialect: 'ckb' });
    expect(parseRoadPlan({ ...PLAN, dialect: 'unsure' })).toEqual({ ...PLAN, dialect: 'unsure' });
  });

  it('takes a plan from an app that does not ask when, leaving the answer unsaid', () => {
    const older: Partial<typeof PLAN> = { ...PLAN };
    delete older.when;
    expect(parseRoadPlan(older)).toEqual({ ...PLAN, when: null });
    for (const when of ROAD_WHEN) expect(parseRoadPlan({ ...PLAN, when })).toEqual({ ...PLAN, when });
  });

  it('gives each moment of the day an hour in the waking day, in the order of the day', () => {
    const hours = ROAD_WHEN.map((w) => ROAD_WHEN_HOUR[w]);
    expect(hours).toEqual([...hours].sort((a, b) => a - b));
    for (const hour of hours) expect(hour >= 7 && hour <= 21).toBe(true);
  });

  it('shows Kurdish outside lessons in the variety chosen, and nothing chosen when unsure', () => {
    expect(roadVariety('kmr')).toBe('kmr');
    expect(roadVariety('ckb')).toBe('ckb');
    expect(roadVariety('unsure')).toBeNull();
    expect(roadVariety(null)).toBeNull();
    expect(roadVariety(undefined)).toBeNull();
  });

  it('sends only a reader straight to the test, since the test is written', () => {
    expect(findsPlaceFirst('new')).toBe(false);
    expect(findsPlaceFirst('some')).toBe(false);
    expect(findsPlaceFirst('talk')).toBe(true);
  });

  it('says a goal as lessons a day and offers the test that skips ahead to anyone past new', () => {
    expect([10, 20, 30, 50].map((g) => lessonsForGoal(g as 10 | 20 | 30 | 50))).toEqual([1, 2, 3, 5]);
    expect(offersJump('new')).toBe(false);
    expect(offersJump('some')).toBe(true);
    expect(offersJump('talk')).toBe(true);
  });

  it('names the road after its learner the way each language says whose it is', () => {
    expect(defaultRoadTitle('Rojda', 'en')).toBe('Rojda’s path');
    expect(defaultRoadTitle('Rojda', 'ku')).toBe('Rêya Rojda');
    expect(defaultRoadTitle('ڕۆژدا', 'ckb')).toBe('ڕێگای ڕۆژدا');
    expect(defaultRoadTitle('روجدا', 'ar')).toBe('طريق روجدا');
    expect(defaultRoadTitle('Rojda', 'de')).toBe('Rojdas Weg');
    expect(defaultRoadTitle('Hans', 'de')).toBe('Hans’ Weg');
    expect(defaultRoadTitle('Rojda', 'nl')).toBe('Rojda’s weg');
    expect(defaultRoadTitle('Azad', 'nl')).toBe('Azads weg');
    expect(defaultRoadTitle('Thomas', 'nl')).toBe('Thomas’ weg');
    expect(defaultRoadTitle('Azad', 'sv')).toBe('Azads väg');
    expect(defaultRoadTitle('Thomas', 'sv')).toBe('Thomas väg');
    expect(defaultRoadTitle('Rojda', 'fr')).toBe('Le chemin de Rojda');
    expect(defaultRoadTitle('Amed', 'fr')).toBe('Le chemin d’Amed');
    expect(defaultRoadTitle('Rojda', 'es')).toBe('El camino de Rojda');
    expect(defaultRoadTitle('Rojda', 'it')).toBe('Rojda’s path');
  });

  it('gives a Turkish name the genitive its vowels call for', () => {
    expect(defaultRoadTitle('Rojda', 'tr')).toBe('Rojda’nın yolu');
    expect(defaultRoadTitle('Azad', 'tr')).toBe('Azad’ın yolu');
    expect(defaultRoadTitle('Mehmet', 'tr')).toBe('Mehmet’in yolu');
    expect(defaultRoadTitle('Hêvî', 'tr')).toBe('Hêvî’nin yolu');
    expect(defaultRoadTitle('Doğu', 'tr')).toBe('Doğu’nun yolu');
    expect(defaultRoadTitle('Ümit', 'tr')).toBe('Ümit’in yolu');
    expect(defaultRoadTitle('Gül', 'tr')).toBe('Gül’ün yolu');
    expect(defaultRoadTitle('Ufuk', 'tr')).toBe('Ufuk’un yolu');
  });

  it('shows the title the learner wrote, else the road named after them', () => {
    expect(roadTitleShown({ name: 'Rojda', title: null }, 'en')).toBe('Rojda’s path');
    expect(roadTitleShown({ name: 'Rojda', title: 'Road to Amed' }, 'ku')).toBe('Road to Amed');
  });
});

describe('roadInitial', () => {
  it('takes the first letter with its marks, in capitals by the language’s own rules', () => {
    expect(roadInitial('  rojda', 'ku')).toBe('R');
    expect(roadInitial('êzdîn', 'ku')).toBe('Ê');
    expect(roadInitial('êzdîn', 'ku')).toBe('Ê');
    expect(roadInitial('ilhan', 'tr')).toBe('İ');
    expect(roadInitial('ئاسۆ', 'ckb')).toBe('ئ');
    expect(roadInitial('   ', 'en')).toBe('');
  });
});
