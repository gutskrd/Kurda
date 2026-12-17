/**
 * Detektîf's suspects (api/content/games/detective) against the pictures the case board draws: a suspect whose id or name
 * is the plain word for an animal or a thing names its picture, that picture is the animal the word says (in any coat
 * its story gives it), every named picture exists, and a character keeps their portrait.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DETECTIVE_ICON_BY_WORD, foldForDialect, isDetectiveSuspectIcon, suspectIcon, type DetectiveSuspectIcon, type GameDialect } from '@kurda/shared';
import { DETECTIVE_CASE_FILES, readCaseFile, type DetectiveCase } from './detective-cases.js';

/**
 * Soranî words for the animals and things a suspect can be, as a case writes them before its endings. ئاگر and باران
 * are left out because they are also given names, as Agir and Baran are in the id table.
 */
const SORANI_WORDS: Readonly<Record<string, DetectiveSuspectIcon>> = {
  سەگ: 'dog',
  پشیلە: 'cat',
  بزن: 'goat',
  مەڕ: 'sheep',
  بەران: 'ram',
  بەرخ: 'lamb',
  کەر: 'donkey',
  ئەسپ: 'horse',
  مانگا: 'cow',
  مریشک: 'hen',
  کۆتر: 'pigeon',
  ماسی: 'fish',
  گورگ: 'wolf',
  ورچ: 'bear',
  ڕێوی: 'fox',
  ئاسک: 'deer',
  مار: 'snake',
  هەنگ: 'bees',
  چا: 'tea',
  تەکسی: 'taxi',
  پاس: 'bus',
  با: 'wind',
  تەم: 'fog',
  ڕێگا: 'road',
  دەهۆڵ: 'drum',
  تەلەفۆن: 'phone',
};

// The endings a word takes in a name: Kurmancî's ezafe (Kûçikê, Bizina, Mêşên, Bayê) and Soranî's definite and plural
// endings and ezafe (مارەکانی, ئاسکە, تەمی, ڕێوییەکە), longest first so the stem is what is left.
const KURMANJI_ENDINGS = ['yên', 'yen', 'ye', 'ya', 'ên', 'en', 'e', 'a'];
const SORANI_ENDINGS = ['ییەکانی', 'ییەکان', 'ییەکە', 'یەکانی', 'یەکان', 'یەکە', 'ەکانی', 'ەکەی', 'ەکان', 'ەکە', 'کانی', 'کەی', 'کان', 'کە', 'ی', 'ە'];

function readCases(dialect: GameDialect): DetectiveCase[] {
  const read = readCaseFile(JSON.parse(readFileSync(DETECTIVE_CASE_FILES[dialect], 'utf8')));
  if (!read.ok) throw new Error(read.issues);
  return read.file.cases;
}

/** The pictures a suspect's id and name say it is, by the first word of its id and every word of its name. */
function wordsSay(s: { id: string; name: string }, dialect: GameDialect): Set<DetectiveSuspectIcon> {
  const said = new Set<DetectiveSuspectIcon>();
  const fromId = DETECTIVE_ICON_BY_WORD[s.id.split('-')[0]!];
  if (fromId) said.add(fromId);
  const table = dialect === 'ckb' ? SORANI_WORDS : DETECTIVE_ICON_BY_WORD;
  const endings = dialect === 'ckb' ? SORANI_ENDINGS : KURMANJI_ENDINGS;
  // Kurmancî writes a bee as two words too (mêşên hingiv, honey flies); mêş alone is a fly, which says no picture.
  const folded = foldForDialect(s.name, dialect, dialect === 'kmr');
  const named = dialect === 'kmr' ? folded.replace(/\bmes(?:en|a|e)? hingiv\b/g, 'meshingiv') : folded;
  for (const word of named.split(' ')) {
    const stems = [word, ...endings.filter((e) => word.length > e.length + 1 && word.endsWith(e)).map((e) => word.slice(0, -e.length))];
    for (const stem of stems) if (Object.prototype.hasOwnProperty.call(table, stem)) said.add(table[stem]!);
  }
  return said;
}

/** Whether a picture is the animal a word says, in its own coat or one its story gives it (black-dog for kûçik). */
const isAnimal = (icon: string, word: DetectiveSuspectIcon): boolean => icon === word || icon.endsWith(`-${word}`);

describe.each(['kmr', 'ckb'] as const)('the %s cases’ suspect pictures', (dialect) => {
  const cases = readCases(dialect);
  const suspects = cases.flatMap((c) => c.suspects.map((s) => ({ ...s, slug: c.slug })));

  it('name a picture wherever a suspect’s id or name is the word for an animal or a thing, and the one the word says', () => {
    const wrong = suspects.flatMap((s) => {
      const said = [...wordsSay(s, dialect)];
      if (said.length === 0) return [];
      if (!s.icon) return [`${s.slug}/${s.id} (${s.name}) is ${said.join(' or ')} but names no picture`];
      return said.some((w) => isAnimal(s.icon!, w)) ? [] : [`${s.slug}/${s.id} (${s.name}) is ${said.join(' or ')} but names ${s.icon}`];
    });
    expect(wrong).toEqual([]);
  });

  it('name only pictures the board can draw, and draw each as the picture it names', () => {
    const named = suspects.filter((s) => s.icon !== undefined);
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((s) => !isDetectiveSuspectIcon(s.icon)).map((s) => `${s.slug}/${s.id}: ${s.icon}`)).toEqual([]);
    expect(named.filter((s) => suspectIcon({ id: s.id, icon: s.icon }) !== s.icon).map((s) => `${s.slug}/${s.id}`)).toEqual([]);
  });

  it('leave a character’s portrait alone: no suspect has both a portrait and a picture', () => {
    expect(suspects.filter((s) => s.portrait && s.icon).map((s) => `${s.slug}/${s.id}`)).toEqual([]);
  });
});

describe('the suspect word check', () => {
  it('reads a word through its endings in both dialects, and leaves people and given names alone', () => {
    const says = (id: string, name: string, dialect: GameDialect): string[] => [...wordsSay({ id, name }, dialect)];
    expect(says('x', 'Kûçikê reş', 'kmr')).toEqual(['dog']);
    expect(says('x', 'Mêşên hingiv', 'kmr')).toEqual(['bees']);
    expect(says('x', 'Mêşhingivên kûvî', 'kmr')).toEqual(['bees']);
    expect(says('x', 'Mêşên reş', 'kmr')).toEqual([]);
    expect(says('x', 'Bayê sar', 'kmr')).toEqual(['wind']);
    expect(says('x', 'Kevoka nameyan', 'kmr')).toEqual(['pigeon']);
    expect(says('x', 'مارەکانی ژێر زەوی', 'ckb')).toEqual(['snake']);
    expect(says('x', 'ڕێوییەکە', 'ckb')).toEqual(['fox']);
    expect(says('x', 'تەمی سیپان', 'ckb')).toEqual(['fog']);
    expect(says('agir', 'Agirê çiyan', 'kmr')).toEqual([]);
    expect(says('baran', 'Baran', 'kmr')).toEqual([]);
    expect(says('x', 'پاسەوانەکە', 'ckb')).toEqual([]);
    expect(says('x', 'Şivan', 'kmr')).toEqual([]);
  });
});
