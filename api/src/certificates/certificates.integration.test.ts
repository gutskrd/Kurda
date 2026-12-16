/**
 * Road certificates against real Postgres: who earns one and with which stamp, claiming and correcting it, the register
 * that keeps every printed certificate unchanged, checking a number, withdrawal, and what leaves with the account.
 * The road here is a small course of its own (two chapters, five lessons) so the real one is never touched.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { formatCertificateCode } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { eraseAccountData } from '../gdpr/service.js';
import { pass2fa } from '../test/admin-2fa.js';
import { activate } from '../test/activate.js';
import { removeCourses } from '../test/courses.js';
import { exportCertificates } from './gdpr.js';
import { CertificateService, roadDone } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

describe.skipIf(!DATABASE_URL)('road certificates (integration)', () => {
  const s = Date.now().toString(36);
  const slug = `cert-road-${s}`;
  let app: FastifyInstance;
  let pool: pg.Pool;
  let certificates: CertificateService;
  let courseId = '';
  const userIds: string[] = [];
  /** the road's lessons, each with its two exercises; the last is held back until a test publishes it */
  const lessons: { id: string; exercises: string[] }[] = [];

  async function register(name: string, ip: string, roles = '{}'): Promise<{ id: string; token: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `${name}_${s}@it.kurda.app`,
        username: `${name}_${s}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    const id = res.json().user.id as string;
    userIds.push(id);
    await pool.query(`UPDATE users SET roles = $2, timezone = 'UTC' WHERE id = $1`, [id, roles]);
    const token = res.json().tokens.accessToken as string;
    if (roles !== '{}') await pass2fa(app, token, ip);
    return { id, token };
  }

  /** One finished session of a lesson, with `right` of its two answers accepted. */
  async function finish(userId: string, lesson: { id: string; exercises: string[] }, right = 2): Promise<void> {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, expires_at, completed_at)
       VALUES ($1, $2, 2, now() + interval '1 hour', now()) RETURNING id`,
      [userId, lesson.id],
    );
    for (const [i, exercise] of lesson.exercises.entries()) {
      await pool.query(`INSERT INTO session_answers (session_id, exercise_id, verdict, accepted) VALUES ($1, $2, $3, $4)`, [
        rows[0]!.id,
        exercise,
        i < right ? 'correct' : 'wrong',
        i < right,
      ]);
    }
  }

  const finishAll = async (userId: string, times: number) => {
    for (let t = 0; t < times; t++) for (const lesson of lessons) await finish(userId, lesson);
  };

  beforeAll(async () => {
    app = buildApp(loadConfig({ DATABASE_URL, ...(REDIS_URL ? { REDIS_URL } : {}), NODE_ENV: 'test', LOG_LEVEL: 'fatal' }));
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    certificates = new CertificateService(pool, slug);

    const course = await pool.query<{ id: string }>(`INSERT INTO courses (slug, title_ku, title_en) VALUES ($1, 'Rê', 'Road') RETURNING id`, [slug]);
    courseId = course.rows[0]!.id;
    // two chapters: two lessons in the first, three in the second
    for (const [u, count] of [2, 3].entries()) {
      const unit = await pool.query<{ id: string }>(`INSERT INTO units (course_id, position, title_ku, title_en) VALUES ($1, $2, 'Beş', 'Chapter') RETURNING id`, [
        courseId,
        u + 1,
      ]);
      const skill = await pool.query<{ id: string }>(`INSERT INTO skills (unit_id, position, title_ku, title_en) VALUES ($1, 1, 'Jêhatî', 'Skill') RETURNING id`, [
        unit.rows[0]!.id,
      ]);
      for (let p = 1; p <= count; p++) {
        const lesson = await pool.query<{ id: string }>(`INSERT INTO lessons (skill_id, position, title_ku, title_en) VALUES ($1, $2, 'Ders', 'Lesson') RETURNING id`, [
          skill.rows[0]!.id,
          p,
        ]);
        const exercises: string[] = [];
        for (const position of [1, 2]) {
          const ex = await pool.query<{ id: string }>(
            `INSERT INTO exercises (lesson_id, position, type, payload) VALUES ($1, $2, 'multiple_choice', '{}'::jsonb) RETURNING id`,
            [lesson.rows[0]!.id, position],
          );
          exercises.push(ex.rows[0]!.id);
        }
        lessons.push({ id: lesson.rows[0]!.id, exercises });
      }
    }
    await pool.query(`UPDATE lessons SET status = 'published' WHERE id = ANY($1::uuid[])`, [lessons.slice(0, 4).map((l) => l.id)]);
  });

  afterAll(async () => {
    if (userIds.length) await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [userIds]);
    await removeCourses(pool, courseId ? [courseId] : []);
    await pool.end();
    await app.close();
  });

  it('earns nothing while a chapter is held back, however much is finished', async () => {
    const { id } = await register('certheld', '10.171.0.1');
    await finishAll(id, 1);
    expect(await certificates.road()).toEqual({ chapters: 2, chaptersOut: 1, lessons: 4, whole: false });
    const standing = await certificates.standing(id);
    expect(standing).toMatchObject({ earned: null, canClaim: false, certificate: null, finished: { once: 4, twice: 0, thrice: 0 } });
    await expect(certificates.claim(id, { name: 'Rojda Amed' })).rejects.toMatchObject({ code: 'CERTIFICATE_NOT_EARNED' });

    expect(await roadDone(pool, id, slug)).toBe(false);

    await pool.query(`UPDATE lessons SET status = 'published' WHERE id = $1`, [lessons[4]!.id]);
    expect(await certificates.road()).toEqual({ chapters: 2, chaptersOut: 2, lessons: 5, whole: true });
    // the garden's apple cup comes by the same rule, so it comes now that the lesson finished early is out
    expect(await roadDone(pool, id, slug)).toBe(true);
  });

  it('counts a lesson only for a finish that got at least half of it right', async () => {
    const { id } = await register('certhalf', '10.171.0.2');
    for (const lesson of lessons) await finish(id, lesson, 0);
    expect((await certificates.standing(id)).finished).toEqual({ once: 0, twice: 0, thrice: 0 });
    expect(await roadDone(pool, id, slug)).toBe(false);
    for (const lesson of lessons) await finish(id, lesson, 1);
    const standing = await certificates.standing(id);
    expect(standing.finished).toEqual({ once: 5, twice: 0, thrice: 0 });
    expect(standing).toMatchObject({ earned: 1, canClaim: true, correctionsLeft: 0 });
    expect(await roadDone(pool, id, slug)).toBe(true);
  });

  it('issues a first certificate under the name given, then a better one when every lesson is done three times', async () => {
    const { id } = await register('certgold', '10.171.0.3');
    await finishAll(id, 1);
    await expect(certificates.claim(id, {})).rejects.toMatchObject({ code: 'INVALID_NAME' });
    await expect(certificates.claim(id, { name: 'see https://example.org' })).rejects.toMatchObject({ code: 'INVALID_NAME' });

    const first = await certificates.claim(id, { name: '  rojda   Amed ', locale: 'ckb' });
    expect(first.issued).toBe(true);
    expect(first.certificate).toMatchObject({ tier: 1, chapters: 2, lessons: 5, locale: 'ckb', status: 'valid' });
    expect(first.certificate.name).toMatch(/Amed$/);
    expect(first.certificate.code).toMatch(/^[0-9A-HJKMNP-TV-Z]{16}$/);
    // a second tap with nothing new gives back the same certificate
    const again = await certificates.claim(id, { name: 'Someone Else' });
    expect(again).toEqual({ certificate: first.certificate, issued: false });

    await finishAll(id, 2);
    const gold = await certificates.claim(id, { name: 'Someone Else', locale: 'de' });
    expect(gold.issued).toBe(true);
    // the better stamp keeps the name and language already printed, under a new number
    expect(gold.certificate).toMatchObject({ tier: 3, name: first.certificate.name, locale: 'ckb', status: 'valid' });
    expect(gold.certificate.code).not.toBe(first.certificate.code);
    expect(await certificates.check(first.certificate.code)).toMatchObject({ status: 'replaced', tier: 1 });
    expect((await certificates.standing(id)).canClaim).toBe(false);
  });

  it('corrects the name or language twice at most, each time under a new number with the same day earned', async () => {
    const { id } = await register('certfix', '10.171.0.4');
    await finishAll(id, 1);
    const { certificate } = await certificates.claim(id, { name: 'Şêrko Bêkes', locale: 'ku' });
    expect(await certificates.correct(id, { name: 'Şêrko Bêkes' })).toEqual(certificate);
    await expect(certificates.correct(id, { locale: 'xx' })).rejects.toMatchObject({ code: 'INVALID_LOCALE' });
    const renamed = await certificates.correct(id, { name: 'Şêrko Bêkes Amed' });
    expect(renamed).toMatchObject({ name: 'Şêrko Bêkes Amed', locale: 'ku', tier: 1, earnedOn: certificate.earnedOn });
    const relanguaged = await certificates.correct(id, { locale: 'en' });
    expect(relanguaged).toMatchObject({ name: 'Şêrko Bêkes Amed', locale: 'en' });
    await expect(certificates.correct(id, { locale: 'fr' })).rejects.toMatchObject({ code: 'CORRECTIONS_USED' });
    expect((await certificates.standing(id)).correctionsLeft).toBe(0);
    expect(await certificates.check(certificate.code)).toMatchObject({ status: 'replaced' });
  });

  it('never changes a certificate once printed', async () => {
    const { id } = await register('certlock', '10.171.0.5');
    await finishAll(id, 1);
    const { certificate } = await certificates.claim(id, { name: 'Ava Locke' });
    await expect(pool.query(`UPDATE certificates SET name = 'Someone Else' WHERE code = $1`, [certificate.code])).rejects.toThrow(/never changed/);
    await expect(pool.query(`UPDATE certificates SET tier = 3 WHERE code = $1`, [certificate.code])).rejects.toThrow(/never changed/);
    // only one current certificate per holder and road
    await expect(
      pool.query(
        `INSERT INTO certificates (code, user_id, course, name, locale, tier, chapters, lessons, reason, earned_on)
         VALUES ('0000000000000000', $1, $2, 'Ava Locke', 'en', 3, 2, 5, 'earned', current_date)`,
        [id, slug],
      ),
    ).rejects.toThrow(/certificates_one_current/);
  });

  it('checks a number as printed or as typed, and answers nothing for one it does not hold', async () => {
    const { id } = await register('certcheck', '10.171.0.6');
    await finishAll(id, 2);
    const { certificate } = await certificates.claim(id, { name: 'Dilan Rêber', locale: 'en' });

    const typed = formatCertificateCode(certificate.code).toLowerCase().replace(/0/g, 'o');
    const checked = await app.inject({ method: 'GET', url: `/certificates/${encodeURIComponent(typed)}`, remoteAddress: '10.171.1.1' });
    expect(checked.statusCode).toBe(200);
    expect(checked.headers['cache-control']).toBe('no-store');
    expect(checked.headers['x-robots-tag']).toBe('noindex');
    expect(checked.json()).toEqual({ ...certificate, status: 'valid' });

    for (const unknown of ['0000000000000000', 'HV-NOT-A-CODE', 'x'.repeat(40)]) {
      const res = await app.inject({ method: 'GET', url: `/certificates/${unknown}`, remoteAddress: '10.171.1.1' });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ code: 'CERTIFICATE_NOT_FOUND' });
    }

    const pdf = await app.inject({ method: 'GET', url: `/certificates/${certificate.code}/pdf`, remoteAddress: '10.171.1.2' });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toBe(`attachment; filename="Bawername-Hevalo-${certificate.code}.pdf"`);
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('asks for an account of one’s own to see or claim one', async () => {
    expect((await app.inject({ method: 'GET', url: '/me/certificate', remoteAddress: '10.171.1.3' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/me/certificate', payload: {}, remoteAddress: '10.171.1.3' })).statusCode).toBe(401);
    const { token } = await register('certnone', '10.171.0.7');
    const mine = await app.inject({ method: 'GET', url: '/me/certificate', headers: { authorization: `Bearer ${token}` }, remoteAddress: '10.171.1.3' });
    expect(mine.statusCode).toBe(200);
    expect(mine.json()).toMatchObject({ certificate: null, canClaim: false });
    const nothing = await app.inject({
      method: 'PATCH',
      url: '/me/certificate',
      headers: { authorization: `Bearer ${token}` },
      payload: {},
      remoteAddress: '10.171.1.3',
    });
    expect(nothing.json()).toMatchObject({ code: 'NOTHING_TO_CHANGE' });
  });

  it('certifies a child under the name a parent gave the profile, which the child cannot change', async () => {
    const { id } = await register('certkid', '10.171.0.8');
    await pool.query(`UPDATE users SET kind = 'child', display_name = 'Zîn' WHERE id = $1`, [id]);
    await finishAll(id, 1);
    const { certificate } = await certificates.claim(id, { name: 'Anything Else', locale: 'ku' });
    expect(certificate).toMatchObject({ name: 'Zîn', locale: 'ku' });
    await expect(certificates.correct(id, { name: 'Anything Else' })).rejects.toMatchObject({ code: 'NAME_FIXED' });
  });

  it('shows a child’s certificate to anyone with its number under the first name and an initial only', async () => {
    const { id } = await register('certkid2', '10.171.0.11');
    await pool.query(`UPDATE users SET kind = 'child', display_name = 'Rojda Kaya' WHERE id = $1`, [id]);
    await finishAll(id, 1);
    const { certificate } = await certificates.claim(id, {});
    expect(certificate.name).toBe('Rojda Kaya');
    expect((await certificates.standing(id)).certificate).toMatchObject({ name: 'Rojda Kaya' });

    const checked = await app.inject({ method: 'GET', url: `/certificates/${certificate.code}`, remoteAddress: '10.171.1.5' });
    expect(checked.json()).toMatchObject({ code: certificate.code, name: 'Rojda K.', status: 'valid' });
    expect(JSON.stringify(checked.json())).not.toContain('Kaya');
    const pdf = await app.inject({ method: 'GET', url: `/certificates/${certificate.code}/pdf`, remoteAddress: '10.171.1.5' });
    expect(pdf.statusCode).toBe(200);

    const adult = await register('certgrown', '10.171.0.12');
    await finishAll(adult.id, 1);
    const grown = await certificates.claim(adult.id, { name: 'Rojda Kaya' });
    expect(await certificates.check(grown.certificate.code)).toMatchObject({ name: 'Rojda Kaya' });
  });

  it('lets staff withdraw a holder’s certificates, after which none checks out and none can be claimed', async () => {
    const admin = await register('certadmin', '10.171.0.9', '{admin}');
    const { id } = await register('certbad', '10.171.0.10');
    await finishAll(id, 1);
    const first = await certificates.claim(id, { name: 'Mîrza Kurd' });
    await finishAll(id, 1);
    const second = await certificates.claim(id, { name: 'Mîrza Kurd' });

    const looked = await app.inject({
      method: 'GET',
      url: `/admin/certificates/${second.certificate.code}`,
      headers: { authorization: `Bearer ${admin.token}` },
      remoteAddress: '10.171.0.9',
    });
    expect(looked.json()).toMatchObject({ code: second.certificate.code, userId: id, status: 'valid', withdrawnReason: null });

    const withdrawn = await app.inject({
      method: 'POST',
      url: `/admin/certificates/${second.certificate.code}/withdraw`,
      headers: { authorization: `Bearer ${admin.token}` },
      payload: { reason: 'finished by someone else' },
      remoteAddress: '10.171.0.9',
    });
    expect(withdrawn.json()).toEqual({ withdrawn: 2 });
    // The audit row is written once the reply has gone, so it is waited for rather than read at once.
    const audited = async () =>
      (
        await pool.query(`SELECT action, target_type, reason FROM admin_audit_log WHERE admin_id = $1 AND target_id = $2`, [
          admin.id,
          second.certificate.code,
        ])
      ).rows;
    let rows = await audited();
    for (let i = 0; i < 40 && rows.length === 0; i++) {
      await new Promise((r) => setTimeout(r, 25));
      rows = await audited();
    }
    expect(rows).toEqual([{ action: 'POST /admin/certificates/:code/withdraw', target_type: 'certificate', reason: 'finished by someone else' }]);

    for (const c of [first.certificate, second.certificate]) expect(await certificates.check(c.code)).toEqual({ code: c.code, status: 'withdrawn' });
    const pdf = await app.inject({ method: 'GET', url: `/certificates/${second.certificate.code}/pdf`, remoteAddress: '10.171.1.4' });
    expect(pdf.statusCode).toBe(410);
    await expect(certificates.claim(id, {})).rejects.toMatchObject({ code: 'CERTIFICATE_WITHDRAWN' });
    expect((await certificates.standing(id)).canClaim).toBe(false);
    await expect(pool.query(`UPDATE certificates SET withdrawn_at = NULL, withdrawn_reason = NULL WHERE code = $1`, [first.certificate.code])).rejects.toThrow(
      /withdrawn once/,
    );

    // to anyone but staff the staff routes are not there
    const learner = await register('certnosy', '10.171.0.11');
    const refused = await app.inject({
      method: 'POST',
      url: `/admin/certificates/${first.certificate.code}/withdraw`,
      headers: { authorization: `Bearer ${learner.token}` },
      payload: { reason: 'because' },
      remoteAddress: '10.171.0.11',
    });
    expect(refused.statusCode).toBe(404);
  });

  it('goes into the holder’s data download, and leaves with the account', async () => {
    const { id } = await register('certgone', '10.171.0.12');
    await finishAll(id, 1);
    const { certificate } = await certificates.claim(id, { name: 'Berfîn Azad' });
    expect(await exportCertificates(pool, id)).toEqual([
      expect.objectContaining({ code: certificate.code, name: 'Berfîn Azad', tier: 1, reason: 'earned', replaced: false, withdrawnAt: null }),
    ]);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await eraseAccountData(client, id);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    expect(await certificates.check(certificate.code)).toBeNull();
    expect(await exportCertificates(pool, id)).toEqual([]);
  });
});
