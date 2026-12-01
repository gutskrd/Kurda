/**
 * The lesson and alphabet recordings no character is shown saying, for the admin Characters page to settle one by one:
 *
 *   GET /admin/audio/unvoiced
 *
 * Each comes with who recorded it and the character it most likely is (`suggestSpeaker`): the one the recorder's account
 * is linked to on "Record by person", or the one nearly all their other recordings are said as. Only a suggestion:
 * nothing changes until an editor saves a choice through PATCH /admin/audio/:kind, which audits it. Dictionary
 * pronunciations are not here, since who recorded them was never kept. A read, so it writes no audit entry.
 */
import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import { ALPHABET_CLIPS, SPEAKERS, isSpeakerId, suggestSpeaker, type SpeakerId, type UnvoicedRecording, type UnvoicedRecordings } from '@kurda/shared';

/** The most listed at once: every recording made before the characters, many times over. */
export const UNVOICED_MAX = 2000;

interface Row {
  kind: 'lesson' | 'alphabet';
  key: string;
  text: string | null;
  url: string;
  duration_ms: number | null;
  updated_at: Date;
  who: string | null;
  username: string | null;
}

const SAY = new Map(ALPHABET_CLIPS.map((c) => [c.key, c.say]));

export function registerUnvoicedList(app: FastifyInstance, canRecord: preHandlerHookHandler): void {
  app.get(
    '/admin/audio/unvoiced',
    { config: { rateLimit: { max: 60, windowMs: 60_000 } }, preHandler: canRecord },
    async (): Promise<UnvoicedRecordings> => {
      const { rows } = await app.db.query<Row>(
        `SELECT r.kind, r.key, r.text, r.url, r.duration_ms, r.updated_at, r.who, u.username
           FROM (SELECT 'lesson' AS kind, key, text, url, duration_ms, updated_at, recorded_by AS who FROM lesson_audio WHERE speaker IS NULL
                 UNION ALL
                 SELECT 'alphabet', key, NULL, url, duration_ms, updated_at, updated_by FROM alphabet_audio WHERE speaker IS NULL) r
           LEFT JOIN users u ON u.id = r.who AND u.deleted_at IS NULL
          ORDER BY r.who NULLS LAST, r.kind, r.key
          LIMIT $1`,
        [UNVOICED_MAX],
      );
      const people = [...new Set(rows.flatMap((r) => (r.who && r.username ? [r.who] : [])))];
      const [linked, said] = await Promise.all([linkedCharacters(app, people), saidAs(app, people)]);
      const items: UnvoicedRecording[] = [];
      for (const r of rows) {
        const text = r.kind === 'alphabet' ? SAY.get(r.key) : r.text;
        // an alphabet sound no longer in the catalogue is not played anywhere, so there is nothing to settle
        if (!text) continue;
        const known = r.who !== null && r.username !== null;
        items.push({
          kind: r.kind,
          key: r.key,
          text,
          url: r.url,
          durationMs: r.duration_ms,
          recordedAt: r.updated_at.toISOString(),
          recordedBy: known ? r.username : null,
          suggestion: known ? suggestSpeaker(linked.get(r.who!) ?? [], said.get(r.who!) ?? {}) : null,
        });
      }
      return { items };
    },
  );
}

/** The characters each account is linked to on "Record by person" (narrators and other parts aside). */
async function linkedCharacters(app: FastifyInstance, people: readonly string[]): Promise<Map<string, SpeakerId[]>> {
  const out = new Map<string, SpeakerId[]>();
  if (people.length === 0) return out;
  const { rows } = await app.db.query<{ user_id: string; voice: string }>(
    `SELECT user_id, voice FROM recording_voices WHERE user_id = ANY($1::uuid[]) AND voice = ANY($2::text[])`,
    [people, SPEAKERS],
  );
  for (const r of rows) if (isSpeakerId(r.voice)) out.set(r.user_id, [...(out.get(r.user_id) ?? []), r.voice]);
  return out;
}

/** How many of each account's recordings with a character are said by each. */
async function saidAs(app: FastifyInstance, people: readonly string[]): Promise<Map<string, Partial<Record<SpeakerId, number>>>> {
  const out = new Map<string, Partial<Record<SpeakerId, number>>>();
  if (people.length === 0) return out;
  const { rows } = await app.db.query<{ who: string; speaker: string; n: number }>(
    `SELECT who, speaker, count(*)::int AS n
       FROM (SELECT recorded_by AS who, speaker FROM lesson_audio WHERE speaker IS NOT NULL AND recorded_by = ANY($1::uuid[])
             UNION ALL
             SELECT updated_by, speaker FROM alphabet_audio WHERE speaker IS NOT NULL AND updated_by = ANY($1::uuid[])) s
      GROUP BY who, speaker`,
    [people],
  );
  for (const r of rows) if (isSpeakerId(r.speaker)) out.set(r.who, { ...(out.get(r.who) ?? {}), [r.speaker]: r.n });
  return out;
}
