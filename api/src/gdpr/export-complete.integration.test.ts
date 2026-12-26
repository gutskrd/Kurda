/** The data export holds the person's messages, comments, tags, people, security log, decisions, lessons and recordings. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { canonicalPair } from '../friends/pair.js';
import { ContentRepository } from '../content/repository.js';
import { seal } from '../security/at-rest.js';
import { ADDRESS_PURPOSE } from '../security/log.js';
import { removeCourses } from '../test/courses.js';
import { FakeStorage } from '../test/fake-storage.js';
import { makeLearner, removeLearners, type TestLearner } from '../test/progress.js';
import { befriend, block } from '../test/social.js';
import { seatInGroup } from '../test/groups.js';
import { exportMessages } from './messages-export.js';
import { GdprService } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const SECRET = 'export-test-secret-0123456789abcdef0123456789';

describe.skipIf(!DATABASE_URL)('the data export, complete (integration)', () => {
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const courses: string[] = [];
  let me: TestLearner, friend: TestLearner, blockedByMe: TestLearner, blocksMe: TestLearner;
  let doc: unknown;
  /** A field of the export by its path, as its JSON reads. */
  const field = (...path: Array<string | number>): unknown => path.reduce<unknown>((v, k) => (v as Record<string | number, unknown> | null)?.[k], doc);
  let groupId = '';

  const dm = (from: string, to: string, body: string, at = 'now()') => {
    const { lo, hi } = canonicalPair(from, to);
    return pool.query(`INSERT INTO dm_messages (user_lo, user_hi, sender_id, body, created_at) VALUES ($1, $2, $3, $4, ${at})`, [lo, hi, from, body]);
  };
  const said = (from: string, body: string, deleted = false) =>
    pool.query(
      `INSERT INTO group_messages (group_id, sender_id, body, created_at, deleted_at) VALUES ($1, $2, $3, now() - interval '1 minute', CASE WHEN $4 THEN now() END)`,
      [groupId, from, body, deleted],
    );

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    me = await makeLearner(pool, `exme_${suffix}`, { country: 'NL', visibility: 'friends' });
    friend = await makeLearner(pool, `exfriend_${suffix}`);
    blockedByMe = await makeLearner(pool, `exblocked_${suffix}`);
    blocksMe = await makeLearner(pool, `exblocker_${suffix}`);
    await pool.query(
      `UPDATE users SET display_name = 'Rojda', profile_photo_key = 'profile/me.webp', consent_version = 'v3', consented_at = now(), analytics_consent = true, kurdish_sign = 'hear' WHERE id = $1`,
      [me.id],
    );
    await pool.query(`UPDATE users SET display_name = 'Heval' WHERE id = $1`, [friend.id]);
    await befriend(pool, me.id, friend.id);
    await block(pool, me.id, blockedByMe.id);
    await block(pool, blocksMe.id, me.id);

    // direct messages both ways
    await dm(me.id, friend.id, 'silav heval', `now() - interval '2 minutes'`);
    await dm(friend.id, me.id, 'silav, tu çawa yî?');

    // a group: what they wrote, what others wrote, and what their chat no longer shows
    groupId = (await pool.query<{ id: string }>(`INSERT INTO groups (name, owner_id) VALUES ($1, $2) RETURNING id`, [`Koma ${suffix}`, friend.id])).rows[0]!.id;
    await seatInGroup(pool, groupId, me.id, friend.id, blockedByMe.id);
    await pool.query(
      `INSERT INTO group_messages (group_id, sender_id, body, created_at) VALUES ($1, $2, 'before the clear', now() - interval '1 hour')`,
      [groupId, friend.id],
    );
    await pool.query(`UPDATE group_members SET chat_cleared_at = now() - interval '30 minutes' WHERE group_id = $1 AND user_id = $2`, [groupId, me.id]);
    await said(me.id, 'ez jî li vir im');
    await said(friend.id, 'bi xêr hatî');
    await said(friend.id, 'taken back', true);
    await said(blockedByMe.id, 'across a block');

    // a comment with a voice note, on a post
    const post = await pool.query<{ id: string }>(
      `INSERT INTO library_posts (type, author_id, author_role, body, title, status) VALUES ('story', $1, 'user', 'Çîrok', 'A story', 'published') RETURNING id`,
      [friend.id],
    );
    await pool.query(
      `INSERT INTO library_comments (post_id, author_id, author_role, body, audio_media_id) VALUES ($1, $2, 'user', 'Pir xweş e', 'audio/note.m4a')`,
      [post.rows[0]!.id, me.id],
    );

    // tags, sensitive ones included
    await pool.query(`INSERT INTO user_tags (user_id, tag_id, source, value) SELECT $1, id, 'self_claim', 'Kurd' FROM tags WHERE key = 'ethnicity'`, [me.id]);

    await pool.query(`INSERT INTO device_tokens (user_id, platform, token) VALUES ($1, 'ios', 'abcdef0123456789secretrest')`, [me.id]);
    await pool.query(`INSERT INTO notification_prefs (user_id, marketing) VALUES ($1, false) ON CONFLICT (user_id) DO UPDATE SET marketing = false`, [me.id]);

    // the security log, one address still kept and one already forgotten
    await pool.query(
      `INSERT INTO security_events (occurred_at, kind, severity, category, user_id, ip_sealed, country, device) VALUES
         (now() - interval '1 day', 'signin.failed', 'notice', 'sign-in', $1, $2, 'NL', 'iPhone'),
         (now() - interval '40 days', 'signin.failed', 'notice', 'sign-in', $1, NULL, 'DE', 'Android')`,
      [me.id, seal(SECRET, ADDRESS_PURPOSE, '203.0.113.7')],
    );

    // a report they filed, a decision on them with its staff note, and the review they asked for
    await pool.query(
      `INSERT INTO reports (reporter_id, reporter_hash, target_type, target_id, category, priority, note) VALUES ($1, 'h', 'user', $2, 'spam', 3, 'sends links')`,
      [me.id, blockedByMe.id],
    );
    const sanction = await pool.query<{ id: string }>(
      `INSERT INTO sanctions (user_id, kind, policy, statement, internal_note, origin) VALUES ($1, 'warning', 'spam', 'Links to the same site, again and again.', 'staff only words', 'moderator') RETURNING id`,
      [me.id],
    );
    await pool.query(`INSERT INTO appeals (sanction_id, user_id, text) VALUES ($1, $2, 'It was one link.')`, [sanction.rows[0]!.id, me.id]);

    // a lesson with an answer, and an item in review
    const repo = new ContentRepository(pool);
    const courseId = await repo.createCourse({ slug: `export-${suffix}`, titleKu: 'K', titleEn: 'Export' });
    courses.push(courseId);
    const skillId = await repo.createSkill(await repo.createUnit(courseId, 1, 'Y', 'Unit'), 1, 'B', 'Basics');
    const lessonId = await repo.createLesson(skillId, 1, 'Silav', 'Greetings');
    const exerciseId = await repo.addExercise(lessonId, 1, 'translate', { prompt: 'hello', accepted: ['silav'] });
    await repo.publishLesson(lessonId);
    const session = await pool.query<{ id: string }>(
      `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, expires_at, completed_at) VALUES ($1, $2, 1, now() + interval '1 day', now()) RETURNING id`,
      [me.id, lessonId],
    );
    await pool.query(`INSERT INTO session_answers (session_id, exercise_id, verdict, accepted) VALUES ($1, $2, 'correct', true)`, [session.rows[0]!.id, exerciseId]);
    await pool.query(`INSERT INTO review_items (user_id, item_id, due_at) VALUES ($1, 'dict:silav', now())`, [me.id]);

    await pool.query(`INSERT INTO recording_voices (user_id, voice) VALUES ($1, $2)`, [me.id, `rojda-${suffix}`]);

    doc = JSON.parse(JSON.stringify(await new GdprService(pool, { storage: new FakeStorage().asStorage, addressSecret: SECRET }).buildExport(me.id)));
  });

  afterAll(async () => {
    await removeLearners(pool, `%_${suffix}@it.kurda.app`);
    await removeCourses(pool, courses);
    await pool.end();
  });

  it('holds the profile’s country, photo, visibility and consent', () => {
    expect(field('user')).toMatchObject({
      country: 'NL',
      kurdish_sign: 'hear',
      profile_visibility: 'friends',
      profile_photo_url: 'https://cdn.test/profile/me.webp',
      consent_version: 'v3',
      analytics_consent: true,
    });
    expect(field('user', 'consented_at')).toEqual(expect.any(String));
  });

  it('holds direct messages both ways, each with who sent it', () => {
    expect(field('messages', 'direct', 'complete')).toBe(true);
    expect(field('messages', 'direct', 'messages')).toEqual([
      expect.objectContaining({ body: 'silav, tu çawa yî?', sent: false, fromHandle: friend.username, fromName: 'Heval', withHandle: friend.username }),
      expect.objectContaining({ body: 'silav heval', sent: true, fromHandle: me.username, fromName: 'Rojda', withHandle: friend.username }),
    ]);
  });

  it('holds group messages as their chat shows them, and all of their own', () => {
    const bodies = (field('messages', 'groups', 'messages') as Array<{ body: string; group: string }>).map((m) => m.body).sort();
    expect(bodies).toEqual(['bi xêr hatî', 'ez jî li vir im']);
    expect(field('messages', 'groups', 'messages', 0, 'group')).toBe(`Koma ${suffix}`);
  });

  it('says when a list was cut at its cap', async () => {
    const cut = await exportMessages(pool, me.id, 1);
    expect(cut.direct).toMatchObject({ complete: false, messages: [expect.objectContaining({ body: 'silav, tu çawa yî?' })] });
    expect(cut.direct.messages).toHaveLength(1);
  });

  it('holds comments with voice notes as links, and every tag', () => {
    expect(field('comments', 'complete')).toBe(true);
    expect(field('comments', 'onPosts')).toEqual([
      expect.objectContaining({ body: 'Pir xweş e', post_title: 'A story', voiceNoteUrl: 'https://cdn.test/audio/note.m4a' }),
    ]);
    expect(field('tags')).toEqual([expect.objectContaining({ key: 'ethnicity', sensitive: true, value: 'Kurd' })]);
  });

  it('holds whom they follow, who follows them, and the people they blocked, but not who blocked them', () => {
    expect(field('following')).toEqual([expect.objectContaining({ handle: friend.username, friends: true, i_follow: true, follows_me: true })]);
    expect(field('blocked')).toEqual([expect.objectContaining({ handle: blockedByMe.username })]);
    expect(JSON.stringify(doc)).not.toContain(blocksMe.username);
  });

  it('shows only the start of a push token', () => {
    expect(field('pushDevices')).toEqual([expect.objectContaining({ platform: 'ios', token_start: 'abcdef01…' })]);
    expect(JSON.stringify(doc)).not.toContain('secretrest');
    expect(field('notificationSettings')).toMatchObject({ marketing: false });
  });

  it('holds the security log, with an address only while one is kept', () => {
    expect(field('securityLog', 'events')).toEqual([
      { occurred_at: expect.any(String), kind: 'signin.failed', device: 'iPhone', country: 'NL', ip: '203.0.113.7' },
      { occurred_at: expect.any(String), kind: 'signin.failed', device: 'Android', country: 'DE', ip: null },
    ]);
  });

  it('holds reports filed, decisions and reviews, without what staff wrote for each other', () => {
    expect(field('reportsFiled', 'reports')).toEqual([expect.objectContaining({ category: 'spam', note: 'sends links', status: 'open' })]);
    expect(field('sanctions')).toEqual([expect.objectContaining({ kind: 'warning', statement: 'Links to the same site, again and again.' })]);
    expect(field('reviewsAsked')).toEqual([expect.objectContaining({ text: 'It was one link.', status: 'open' })]);
    expect(JSON.stringify(doc)).not.toContain('staff only words');
  });

  it('holds lessons with their answers, the review schedule and recordings', () => {
    expect(field('progress', 'lessons', 'complete')).toBe(true);
    expect(field('progress', 'lessons', 'items')).toEqual([
      expect.objectContaining({ lesson: 'Greetings', answers: [expect.objectContaining({ exercise: 1, type: 'translate', verdict: 'correct', accepted: true })] }),
    ]);
    expect(field('progress', 'reviewItems', 'items')).toEqual([expect.objectContaining({ item_id: 'dict:silav' })]);
    expect(field('recordings', 'voices')).toEqual([expect.objectContaining({ voice: `rojda-${suffix}` })]);
  });
});
