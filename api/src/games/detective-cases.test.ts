/**
 * Detective's cases (api/content/games/detective), resolved against the course's conversations and stories as the
 * seeder does, must pass the case-file checks and the writing rules: three to six suspects, four to six three-option
 * questions, no option naming the culprit before the accusation, every card proving something, every player-facing text
 * in all nine languages, and a level matching the course units cited.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_LOCALE_CODES, DIFFICULTY_LEVELS, checkGameContent, learnGame, type GameDialect } from '@kurda/shared';
import { DETECTIVE_CASE_FILES, readCaseFile, resolveCase, type CaseConversation, type CaseStory, type DetectiveCase } from './detective-cases.js';

// the course's conversations as the seeder finds them in the database: each exercise with its payload
const conversations = new Map<string, CaseConversation>();
const road = new URL('../../content/lessons/road/', import.meta.url);
for (const name of readdirSync(road).filter((n) => /^unit-\d+\.json$/.test(n))) {
  const unit = JSON.parse(readFileSync(new URL(name, road), 'utf8')) as {
    units: Array<{ skills: Array<{ lessons: Array<{ exercises: Array<{ type: string; payload: { id?: string } }> }> }> }>;
  };
  for (const u of unit.units)
    for (const s of u.skills)
      for (const l of s.lessons)
        for (const e of l.exercises) if (e.type === 'conversation' && e.payload.id) conversations.set(e.payload.id, { exerciseId: `ex-${e.payload.id}`, payload: e.payload });
}

// the stories as published, by slug
const stories = new Map<string, CaseStory>();
for (const file of ['kurmanci', 'sorani', 'road', 'legends']) {
  const read = JSON.parse(readFileSync(new URL(`../../content/stories/${file}.json`, import.meta.url), 'utf8')) as { stories: Array<{ slug: string; body: string }> };
  for (const s of read.stories) stories.set(s.slug, { id: `story-${s.slug}`, body: s.body });
}

/** The level a case's course units call for: units 1–2 beginner, then up a level every few units. */
const LEVEL_BY_UNIT = (unit: number): number => (unit <= 2 ? 1 : unit <= 4 ? 2 : unit <= 7 ? 3 : unit <= 10 ? 4 : 5);

/** The app's own characters, who are drawn as their portraits. */
const CHARACTERS: Readonly<Record<string, string>> = { hevalo: 'Hevalo', hamo: 'Hamo' };

// Words too common to tell one answer from another.
const FILLER = new Set(
  'the a an and or but of to in on at for with from by over under is are was were be been it its he she his her him they them their we our you your i my me not no yes some any only all too very what who whom which this that these those there here has have had does do did says say said than then just one'.split(' '),
);

const wordsOf = (text: string): string[] => text.toLocaleLowerCase().match(/\p{L}+/gu) ?? [];

/** The same word, or one a short ending away ("apple", "apples"). */
const sameWord = (a: string, b: string): boolean => a === b || (Math.min(a.length, b.length) >= 4 && Math.abs(a.length - b.length) <= 2 && (a.startsWith(b) || b.startsWith(a)));
const hasWord = (text: string, word: string): boolean => wordsOf(text).some((w) => sameWord(w, word));

/** An option's English words that none of the other options of its question has. */
const ownWords = (option: string, others: readonly string[]): string[] =>
  [...new Set(wordsOf(option).filter((w) => w.length >= 3 && !FILLER.has(w)))].filter((w) => !others.some((o) => hasWord(o, w)));

/**
 * Where a question's right answer is already given away: its own English words all in the title, the intro, a suspect's
 * description or a question up to this one, or the whole answer in one of those in any language. A description that
 * names a person does not answer a question about who, so those are read only against the title, intro and questions.
 */
function answersGivenAway(kase: DetectiveCase): string[] {
  const out: string[] = [];
  const phrase = (text: string): string => ` ${wordsOf(text).join(' ')} `;
  kase.steps.forEach((step, i) => {
    const right = step.options[step.correctIndex]!;
    const others = step.options.filter((_, j) => j !== step.correctIndex).map((o) => o.en ?? '');
    const key = ownWords(right.en ?? '', others);
    const aboutSomeone = /^(who|whose)\b/i.test(step.prompt.en ?? '') || kase.suspects.some((s) => key.length > 0 && key.every((w) => hasWord(s.name, w)));
    const sources: Array<[string, Record<string, string>]> = [
      ['the title', kase.title],
      ['the intro', kase.intro],
      ...(aboutSomeone ? [] : kase.suspects.map((s): [string, Record<string, string>] => [`suspect ${s.id}`, s.about])),
      ...kase.steps.slice(0, i + 1).map((s, j): [string, Record<string, string>] => [`question ${j}`, s.prompt]),
    ];
    for (const [where, text] of sources) {
      if (key.length > 0 && key.every((w) => hasWord(text.en ?? '', w))) out.push(`question ${i} (${right.en}): ${where} (en)`);
      for (const [code, answer] of Object.entries(right))
        if (code !== 'en' && wordsOf(answer).join('').length >= 4 && phrase(text[code] ?? '').includes(phrase(answer))) out.push(`question ${i}: ${where} (${code})`);
    }
  });
  return out;
}

/**
 * What a player could not work out from the cards: a right answer none of whose words its own cards say (its own words
 * where it has any), or a culprit no card, question or right answer names.
 */
function unprovenAnswers(kase: DetectiveCase, kurdish: readonly string[]): string[] {
  const out: string[] = [];
  const cards = new Map(kase.evidence.map((e) => [e.id, e.line.en]));
  kase.steps.forEach((step, i) => {
    const said = step.evidence.map((id) => cards.get(id) ?? '').join(' ');
    const english = step.options.map((o) => o.en ?? '');
    const right = english[step.correctIndex]!;
    const own = ownWords(right, english.filter((_, j) => j !== step.correctIndex));
    const key = own.length > 0 ? own : ownWords(right, []);
    if (step.evidence.length === 0 || (key.length > 0 && !key.some((w) => hasWord(said, w)))) out.push(`question ${i}: the cards do not say “${right}”`);
  });
  const culprit = kase.suspects.find((s) => s.id === kase.culprit);
  const told = [...kurdish, ...kase.evidence.map((e) => e.line.en), ...kase.steps.flatMap((s) => [s.prompt.en ?? '', s.options[s.correctIndex]!.en ?? ''])].join(' ');
  // A name may carry an ending in the cards ("Kawa", "Kawayê"; "ئاشپەز", "ئاشپەزی").
  const names = culprit ? wordsOf(culprit.name).filter((w) => w.length >= 3) : [];
  const named = (w: string): boolean => wordsOf(told).some((t) => Math.min(t.length, w.length) >= 4 && (t.startsWith(w) || w.startsWith(t)));
  if (!culprit || !names.some((w) => hasWord(told, w) || named(w))) out.push(`the culprit ${kase.culprit} is named by no card, question or answer`);
  return out;
}

const everyLanguage = (m: Record<string, string> | undefined, where: string): string[] =>
  APP_LOCALE_CODES.filter((code) => !m?.[code]?.trim()).map((code) => `${where}: no ${code}`);

describe.each(['kmr', 'ckb'] as GameDialect[])('the %s cases', (dialect) => {
  const read = readCaseFile(JSON.parse(readFileSync(DETECTIVE_CASE_FILES[dialect], 'utf8')));
  if (!read.ok) throw new Error(read.issues);
  const cases = read.file.cases.filter((c) => !c.retired);

  it('are each of this variety, with a slug of their own', () => {
    expect(cases.every((c) => c.dialect === dialect && c.slug.startsWith(`${dialect}-`))).toBe(true);
    expect(new Set(cases.map((c) => c.slug)).size).toBe(cases.length);
  });

  for (const kase of cases) {
    describe(kase.slug, () => {
      it('finds every line it names, and makes a case file that passes its checks', () => {
        const resolved = resolveCase(kase, conversations, stories);
        if (!resolved.ok) throw new Error(resolved.missing.join('\n'));
        const checked = checkGameContent('case_file', dialect, resolved.payload);
        if (!checked.ok) throw new Error(JSON.stringify(checked.issues));
      });

      it('has three to six suspects, the app’s own characters with their portraits', () => {
        expect(kase.suspects.length).toBeGreaterThanOrEqual(3);
        expect(kase.suspects.length).toBeLessThanOrEqual(6);
        for (const s of kase.suspects) if (CHARACTERS[s.id] === s.name) expect(s.portrait, s.id).toBe(s.id);
      });

      it('asks four to six questions of three options, none of which names the culprit', () => {
        expect(kase.steps.length).toBeGreaterThanOrEqual(4);
        expect(kase.steps.length).toBeLessThanOrEqual(6);
        const culprit = kase.suspects.find((s) => s.id === kase.culprit)!;
        for (const [i, step] of kase.steps.entries()) {
          expect(step.options, `step ${i}`).toHaveLength(3);
          for (const option of step.options) for (const text of Object.values(option)) expect(text.includes(culprit.name), `step ${i}: ${text}`).toBe(false);
        }
      });

      it('gives no answer away before its question is asked, in its title, intro, suspects or earlier questions', () => {
        expect(answersGivenAway(kase)).toEqual([]);
      });

      it('can be solved from its cards: every right answer said by a card it shows, the culprit named', () => {
        const resolved = resolveCase(kase, conversations, stories);
        const kurdish = resolved.ok ? (resolved.payload as { evidence: Array<{ ku: string }> }).evidence.map((e) => e.ku) : [];
        expect(unprovenAnswers(kase, kurdish)).toEqual([]);
      });

      it('uses every card, in a question or named in the solution', () => {
        const used = new Set([...kase.steps.flatMap((s) => s.evidence), ...kase.background]);
        expect(kase.evidence.map((e) => e.id).filter((id) => !used.has(id))).toEqual([]);
        expect([...used].filter((id) => !kase.evidence.some((e) => e.id === id))).toEqual([]);
      });

      it('is written in all nine languages, its cards in every language but their own', () => {
        const missing = [
          ...everyLanguage(kase.title, 'title'),
          ...everyLanguage(kase.intro, 'intro'),
          ...everyLanguage(kase.solution, 'solution'),
          ...kase.suspects.flatMap((s) => everyLanguage(s.about, `suspect ${s.id}`)),
          ...kase.steps.flatMap((s, i) => [...everyLanguage(s.prompt, `step ${i}`), ...s.options.flatMap((o, j) => everyLanguage(o, `step ${i} option ${j}`))]),
          ...kase.hints.flatMap((h, i) => everyLanguage(h, `hint ${i}`)),
          ...kase.evidence.flatMap((e) =>
            everyLanguage({ ...(e.line.meanings ?? {}), en: e.line.en, [dialect === 'kmr' ? 'ku' : 'ckb']: 'the card itself' }, `card ${e.id}`),
          ),
        ];
        expect(missing).toEqual([]);
      });

      it('is at the level of the latest course unit it cites', () => {
        const units = kase.evidence.flatMap((e) => ('conversation' in e.line ? [Number(/^roadu(\d{2})/.exec(e.line.conversation)?.[1] ?? 0)] : []));
        if (units.length > 0) expect(kase.level).toBe(LEVEL_BY_UNIT(Math.max(...units)));
      });
    });
  }

  if (dialect === 'kmr') {
    // Ten a difficulty, well above what the game needs to open, so regular players do not run out of new cases.
    it('offer each difficulty at least ten cases', () => {
      for (const [difficulty, levels] of Object.entries(DIFFICULTY_LEVELS)) {
        const n = cases.filter((c) => (levels as readonly number[]).includes(c.level)).length;
        expect(n, difficulty).toBeGreaterThanOrEqual(Math.max(10, learnGame('detective').minimum));
      }
    });
  }
});

describe('a case file', () => {
  it('may name its background cards, which a step need not prove', () => {
    const minimal = { cases: [] };
    expect(readCaseFile(minimal).ok).toBe(true);
    const one = readCaseFile({ cases: [{ slug: 'kmr-x', dialect: 'kmr', level: 1, title: {}, intro: {}, suspects: [], evidence: [], steps: [], culprit: 'a', solution: {} }] });
    expect(one.ok && (one.file.cases[0] as DetectiveCase).background).toEqual([]);
  });
});
