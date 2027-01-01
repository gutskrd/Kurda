/**
 * What a riddle's or a proverb's translation must hold before it is stored (zod, built on first use). The server and the
 * admin panel check translations; the apps only show them, so this stands apart from lore.ts.
 */
import { z } from 'zod';
import { fitsDialect, type GameDialect } from './games/dialect.js';
import type { AppLocale } from './locales.js';
import { LORE_COUNTS, LORE_LIMITS, originalLocale, type LoreKind, type LoreTranslation, type ProverbTranslation, type RiddleTranslation } from './lore.js';

function buildTranslations() {
  const text = (max: number) => z.string().trim().min(1, 'fill this in').max(max, `keep it to ${max} characters`);
  // An optional field is left out rather than sent empty, so what is there is never blank.
  const optional = (max: number) => text(max).optional();
  const riddle = z.strictObject({
    question: text(LORE_LIMITS.question),
    hints: z.array(text(LORE_LIMITS.hint)).max(LORE_COUNTS.hints.max),
    answer: text(LORE_LIMITS.answer),
    explanation: text(LORE_LIMITS.explanation),
  });
  const proverb = z.strictObject({
    translation: text(LORE_LIMITS.translationShort),
    literal: optional(LORE_LIMITS.translationShort),
    meaning: text(LORE_LIMITS.translationShort),
    explanation: text(LORE_LIMITS.translationLong),
    example: text(LORE_LIMITS.translationLong),
    equivalent: optional(LORE_LIMITS.translationShort),
    context: optional(LORE_LIMITS.translationLong),
  });
  return { riddle, proverb } satisfies Record<LoreKind, z.ZodType>;
}

let translationSchemas: ReturnType<typeof buildTranslations> | null = null;

/** One kind's translation schema (zod), built on first use. */
export function loreTranslationSchema<K extends LoreKind>(kind: K): ReturnType<typeof buildTranslations>[K] {
  translationSchemas ??= buildTranslations();
  return translationSchemas[kind];
}

/** Every text of a translation, by its path. */
function translationTexts(payload: LoreTranslation): Array<{ path: string; text: string }> {
  const out: Array<{ path: string; text: string }> = [];
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === 'string') out.push({ path: key, text: value });
    else if (Array.isArray(value)) value.forEach((v, i) => typeof v === 'string' && out.push({ path: `${key}.${i}`, text: v }));
  }
  return out;
}

/**
 * Whether a translation may be stored: its kind's schema, not the row's own language, the Kurdish interface languages in
 * their own scripts (`ku` in Latin, `ckb` in Arabic), and for a riddle exactly as many hints as the Kurdish, so each
 * stands beside its hint. Returns the trimmed payload or every issue.
 */
export function checkLoreTranslation<K extends LoreKind>(
  kind: K,
  row: { dialect: GameDialect; hints?: number },
  locale: AppLocale,
  payload: unknown,
): { ok: true; payload: K extends 'riddle' ? RiddleTranslation : ProverbTranslation } | { ok: false; issues: Array<{ path: string; message: string }> } {
  if (locale === originalLocale(row.dialect)) {
    return { ok: false, issues: [{ path: '', message: 'this is the language the row is written in: edit the row itself' }] };
  }
  const parsed = loreTranslationSchema(kind).safeParse(payload);
  if (!parsed.success) return { ok: false, issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) };
  const data = JSON.parse(JSON.stringify(parsed.data)) as LoreTranslation;
  const issues: Array<{ path: string; message: string }> = [];
  if (locale === 'ku' || locale === 'ckb') {
    const script: GameDialect = locale === 'ckb' ? 'ckb' : 'kmr';
    for (const { path, text } of translationTexts(data)) {
      if (!fitsDialect(text, script)) issues.push({ path, message: script === 'ckb' ? 'write this in Soranî’s Arabic script only' : 'write this in Kurmancî’s Latin letters only' });
    }
  }
  if (kind === 'riddle' && row.hints !== undefined) {
    const n = (data as RiddleTranslation).hints.length;
    if (n !== row.hints) issues.push({ path: 'hints', message: `the riddle has ${row.hints} hint${row.hints === 1 ? '' : 's'}: translate each of them (this has ${n})` });
  }
  return issues.length > 0 ? { ok: false, issues } : { ok: true, payload: data as K extends 'riddle' ? RiddleTranslation : ProverbTranslation };
}
