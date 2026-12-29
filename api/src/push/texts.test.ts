import { describe, expect, it } from 'vitest';
import type pg from 'pg';
import { APP_LOCALE_CODES, BADGES, badgeDef, type AppLocale } from '@kurda/shared';
import { noticeText, PUSH_COPY, PUSH_LINES, pushLocale, pushText } from './texts.js';
import type { Notification } from './service.js';
import { BadgeService } from '../badges/service.js';
import * as group from '../groups/notices.js';
import * as family from '../family/notices.js';
import * as parental from '../parental/notices.js';
import { plusReminderNotice } from '../iap/reminders.js';

const slots = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();

const teen = { id: '00000000-0000-4000-8000-00000000000a', username: 'roj_14', display_name: 'Rojîn' };
const parent = { id: '00000000-0000-4000-8000-00000000000b', username: 'dayik', display_name: 'Nesrîn' };
const someone = '00000000-0000-4000-8000-00000000000c';
const book = { id: '00000000-0000-4000-8000-00000000000d', name: 'Pirtûkxane' };

/** The day's badge push, as the badge service writes it from what was earned that day. */
async function badgeDayPush(keys: string[]): Promise<Notification> {
  const pool = { query: async () => ({ rows: keys.map((badge_key) => ({ badge_key, tiers: 1 })) }) } as unknown as pg.Pool;
  return (await new BadgeService(pool).dayPush(someone, '2026-11-05'))!;
}

/** The news of people (social/friend-news.ts), as their facts. */
const HAPPENED: ReadonlyArray<Record<string, string>> = [
  { kind: 'followed' },
  { kind: 'friends_now' },
  ...['photo', 'poll', 'voice', 'words'].map((what) => ({ kind: 'friend_post', what })),
  { kind: 'friend_day', what: 'day' },
  { kind: 'commented' },
  { kind: 'answered' },
  { kind: 'reacted', where: 'post', emoji: '😍' },
  { kind: 'reacted', where: 'day', emoji: 'now' },
  { kind: 'post_gift' },
  { kind: 'mention', where: 'comment' },
  { kind: 'garden_visit', what: 'watered' },
  { kind: 'together_ask' },
  { kind: 'joint_ask' },
  { kind: 'joint_joined' },
  { kind: 'joint_declined' },
  { kind: 'joint_posted' },
];
const PEOPLE = HAPPENED.map((data): Record<string, string> => ({ ...data, fromUserId: someone, fromName: 'Rojda' }));

/** Every notice that is pushed, each with whoever it goes to. */
async function pushedNotices(): Promise<Array<{ name: string; to: string; notice: Notification }>> {
  const day = new Date('2026-11-05T12:00:00Z');
  const list: Array<[string, string, Notification]> = [
    ['group removed', someone, group.removedNotice(book)],
    ['group banned for a day', someone, group.bannedNotice(book, '1d', day, null)],
    ['group banned for a week, with a reason', someone, group.bannedNotice(book, '7d', day, 'Spam')],
    ['group banned for good', someone, group.bannedNotice(book, 'perm', null, null)],
    ['one request', someone, group.requestNotice(book, 1)],
    ['three requests', someone, group.requestNotice(book, 3)],
    ['request accepted, back in', someone, group.approvedNotice(book, true)],
    ['request accepted, to be added', someone, group.approvedNotice(book, false)],
    ['request declined, until a day', someone, group.declinedNotice(book, day)],
    ['request declined for good', someone, group.declinedNotice(book, null)],
    ['joined a family', someone, family.joinedNotice({ id: teen.id, name: 'Rojîn' })],
    ['added to a family', teen.id, family.teenAddedNotice({ id: parent.id, name: 'Nesrîn' })],
    ['family ended', someone, family.removedNotice({ id: parent.id, name: 'Nesrîn' }, true)],
    ['taken out of a family', someone, family.removedNotice({ id: parent.id, name: 'Nesrîn' }, false)],
    ['left a family', parent.id, family.leftNotice({ id: someone, name: 'Azad' })],
    [
      'a child asked, before children stopped asking',
      parent.id,
      {
        category: 'friends',
        title: 'Dilan asked you for something',
        body: 'Dilan would like something that is bought. You can answer in Settings, then Family.',
        data: { kind: 'family_asked', childId: someone, childName: 'Dilan' },
      },
    ],
    ['a child turned 13', parent.id, family.thirteenNotice({ id: someone, name: 'Dilan' })],
    ['PIN locked for an hour', parent.id, family.pinLockedNotice(60, day)],
    ['PIN locked for a day', parent.id, family.pinLockedNotice(24 * 60, day)],
    ['parental connected', parent.id, parental.connectedNotice(teen)],
    ['another parent added', someone, parental.parentAddedNotice(teen, parent)],
    ['disconnected by the teen', parent.id, parental.disconnectedNotice(teen)],
    ['stopped by the parent', teen.id, parental.stoppedNotice(parent)],
    ['ended by the parent’s account', teen.id, parental.barredNotice(parent)],
    ['ended at 18, to the teen', teen.id, parental.grownUpTeenNotice(teen)],
    ['ended at 18, to a parent', parent.id, parental.grownUpParentNotice(teen)],
    ['ended as the teen asked', teen.id, parental.leftNotice(parent)],
    ['asked to leave', parent.id, parental.leaveAskedNotice(teen, day)],
    ['stayed after all', parent.id, parental.leaveKeptNotice(teen)],
    ['birth month, to the teen', teen.id, parental.birthNotice(teen, parent, { year: 2011, month: 3 }, 'teen')],
    ['birth month, to a parent', someone, parental.birthNotice(teen, parent, { year: 2011, month: 3 }, 'parent')],
    ['controls changed, to the teen', teen.id, parental.changedNotice(teen, parent, 'teen')],
    ['controls changed, to a parent', someone, parental.changedNotice(teen, parent, 'parent')],
    ['time zone', parent.id, parental.zoneNotice(teen, 'Europe/Berlin')],
    [
      'moved up a league',
      someone,
      {
        category: 'progress',
        title: 'You moved up! 🏔️',
        body: 'Nice view up here.',
        data: { kind: 'league_promotion', weekKey: '2026-11-02', tier: 'kani' },
      },
    ],
    [
      'a Pêla week',
      someone,
      {
        category: 'progress',
        title: 'Top three! 🏆',
        body: 'Even the fish are clapping.',
        data: { kind: 'league_trophy', weekKey: '2026-11-02', tier: 'okyanus' },
      },
    ],
    ['one badge today', someone, await badgeDayPush(['agir'])],
    ['a secret badge today', someone, await badgeDayPush(['tire-rast'])],
    ['three badges today', someone, await badgeDayPush(['agir', 'roj', 'ders'])],
    ['a free week ending', someone, plusReminderNotice({ kind: 'plus_trial_ends', at: day, plan: 'yearly', platform: 'apple', timezone: 'UTC' })],
    ...PEOPLE.map((data): [string, string, Notification] => [`${data.kind} ${data.what ?? data.where ?? ''}`, someone, { category: 'friends', ...noticeText(data), data }]),
  ];
  return list.map(([name, to, notice]) => ({ name, to, notice }));
}

const notices = await pushedNotices();
const OTHERS = APP_LOCALE_CODES.filter((l) => l !== 'en');
const RTL: readonly AppLocale[] = ['ar', 'ckb', 'fa'];

describe('push copy', () => {
  it('has every line in every app language, with the slots the English has', () => {
    const en = PUSH_COPY.en;
    for (const locale of APP_LOCALE_CODES) {
      const lang = PUSH_COPY[locale];
      expect(Object.keys(lang.lines).sort(), locale).toEqual([...PUSH_LINES].sort());
      for (const key of PUSH_LINES) {
        const line = lang.lines[key];
        expect(line.title.trim(), `${locale} ${key}`).not.toBe('');
        expect(line.body.trim(), `${locale} ${key}`).not.toBe('');
        // a name may stand in the title or under it, whichever the language says best
        expect(slots(line.title + line.body), `${locale} ${key}`).toEqual(slots(en.lines[key].title + en.lines[key].body));
        // but in the title where a friend's own words can stand under it
        if (/^shared|^commented|^answered/.test(key)) expect(slots(line.title), `${locale} ${key}`).toEqual(['name']);
      }
      expect(slots(lang.banReason), locale).toEqual(['reason']);
      expect(slots(lang.askBack), locale).toEqual([]);
      if (lang.months) expect(lang.months, locale).toHaveLength(12);
    }
  });

  it('names in Soranî every badge that can still be earned and shown, and no secret one', () => {
    const names = PUSH_COPY.ckb.badges ?? {};
    for (const badge of BADGES.filter((b) => !b.secret && !b.retired)) expect(names[badge.key], badge.key).toBeTruthy();
    for (const key of Object.keys(names)) expect(badgeDef(key)?.secret, key).toBe(false);
  });
});

describe('pushText', () => {
  it('says to an English reader exactly what the notice says', () => {
    for (const { name, to, notice } of notices) {
      expect(pushText(notice, { userId: to, locale: 'en', timeZone: 'UTC' }), name).toEqual({ title: notice.title, body: notice.body });
    }
  });

  it('words every pushed notice in every other app language, with nothing left unfilled', () => {
    for (const locale of OTHERS) {
      for (const { name, to, notice } of notices) {
        const said = pushText(notice, { userId: to, locale, timeZone: 'UTC' });
        expect(said, `${locale} ${name}`).not.toBeNull();
        expect(`${said!.title} ${said!.body}`, `${locale} ${name}`).not.toMatch(/[{}]/);
        expect(said!.title, `${locale} ${name}`).not.toBe(notice.title);
      }
    }
  });

  it('reads the reader’s app language, a browser tag’s language, and English for anything else', () => {
    const notice = group.removedNotice(book);
    const title = (locale: string | null) => pushText(notice, { userId: someone, locale })!.title;
    expect(title('de')).toBe(PUSH_COPY.de.lines.groupRemoved.title);
    expect(title('de-AT')).toBe(PUSH_COPY.de.lines.groupRemoved.title);
    expect(title('ku')).toBe(PUSH_COPY.ku.lines.groupRemoved.title);
    expect(title('pt-BR')).toBe('Removed from a group');
    expect(title(null)).toBe('Removed from a group');
    expect(pushLocale('xx')).toBe('en');
  });

  it('keeps the notice’s own words where it has no copy, or the data lacks what its words need', () => {
    const reader = { userId: someone, locale: 'ku' };
    // letters and streak reminders are written in the reader's language already; an admin's test push is the admin's
    expect(pushText({ data: { kind: 'letter', how: 'window', fromUserId: someone } }, reader)).toBeNull();
    expect(pushText({}, reader)).toBeNull();
    expect(pushText({ data: { kind: 'something_new' } }, reader)).toBeNull();
    // the list's notice of one badge is never pushed, and is not worded as the day's push
    expect(pushText({ data: { kind: 'badge', key: 'agir', tier: '1' } }, reader)).toBeNull();
    expect(pushText({ data: { kind: 'parental_connected', teenId: teen.id } }, reader)).toBeNull();
    expect(pushText({ data: { kind: 'group_banned', groupName: book.name, duration: 'constructor' } }, reader)).toBeNull();
  });

  it('sets names apart in Arabic and Soranî, each line opening in their script, and leaves left-to-right text bare', () => {
    for (const { name, to, notice } of notices) {
      for (const locale of RTL) {
        const said = pushText(notice, { userId: to, locale })!;
        for (const text of [said.title, said.body]) expect(text, `${locale} ${name}`).toMatch(/^[؀-ۿ]/);
      }
      for (const locale of APP_LOCALE_CODES.filter((l) => !RTL.includes(l))) {
        const said = pushText(notice, { userId: to, locale })!;
        expect(`${said.title}${said.body}`, `${locale} ${name}`).not.toMatch(/[⁦-⁩]/);
      }
    }
    expect(pushText(group.removedNotice(book), { userId: someone, locale: 'ar' })!.body).toContain('⁨Pirtûkxane⁩');
    expect(pushText(parental.connectedNotice(teen), { userId: parent.id, locale: 'ckb' })!.body).toContain('⁨Rojîn⁩');
  });

  it('writes a day where the reader is, in their words', () => {
    // late on the 5th in UTC is the 6th in Tokyo
    const notice = group.declinedNotice(book, new Date('2026-11-05T23:30:00Z'));
    const body = (locale: string) => pushText(notice, { userId: someone, locale, timeZone: 'Asia/Tokyo' })!.body;
    expect(body('en')).toContain('on 6 November 2026.');
    expect(body('de')).toContain('am 6. November 2026');
    expect(body('ku')).toContain('di 6 Mijdar 2026 de');
    expect(body('ckb')).toContain('⁨6 تشرینی دووەم 2026⁩');
    // a zone the runtime does not know reads as UTC
    expect(pushText(notice, { userId: someone, locale: 'en', timeZone: 'Mars/Olympus' })!.body).toContain('on 5 November 2026.');
    const birth = parental.birthNotice(teen, parent, { year: 2011, month: 3 }, 'teen');
    expect(pushText(birth, { userId: teen.id, locale: 'ku' })!.body).toContain('wek Adar 2011');
    expect(pushText(birth, { userId: teen.id, locale: 'es' })!.body).toContain('a marzo de 2011');
  });

  it('words the end at 18 for whoever reads it', () => {
    const toTeen = parental.grownUpTeenNotice(teen);
    const toParent = parental.grownUpParentNotice(teen);
    expect(pushText(toTeen, { userId: teen.id, locale: 'de' })!.body).toBe(PUSH_COPY.de.lines.parentalEndedAgeTeen.body);
    expect(pushText(toParent, { userId: parent.id, locale: 'de' })!.body).toBe('Die Elternkontrolle ist beendet, weil Rojîn jetzt 18 ist.');
  });

  it('names a badge in Kurdish in every language, in Soranî letters for a Soranî reader', async () => {
    const push = await badgeDayPush(['agir']);
    expect(pushText(push, { userId: someone, locale: 'fr' })!.title).toBe('Nouveau badge : Agir');
    expect(pushText(push, { userId: someone, locale: 'ckb' })!.title).toBe('نیشانەی نوێ: \u2068ئاگر\u2069');
  });
});

describe('pushText keeps back in every language what the notice keeps back', () => {
  const bait = { message: 'BAIT-MESSAGE', note: 'BAIT-NOTE', why: 'BAIT-WHY' };
  const said = (notice: Notification, to: string, locale: AppLocale) => {
    const out = pushText({ data: { ...notice.data!, ...bait } }, { userId: to, locale })!;
    return `${out.title} ${out.body}`;
  };

  it('never names a secret badge, even one whose key comes along', async () => {
    const secret = await badgeDayPush(['tire-rast']);
    expect(secret.data?.key).toBeUndefined();
    const withKey: Notification = { ...secret, data: { ...secret.data!, key: 'tire-rast' } };
    for (const locale of APP_LOCALE_CODES) {
      for (const notice of [secret, withKey]) {
        const text = said(notice, someone, locale);
        expect(text, locale).toBe(`${PUSH_COPY[locale].lines.badgeSecret.title} ${PUSH_COPY[locale].lines.badgeSecret.body}`);
        expect(text, locale).not.toMatch(/Tîrê rast|tire-rast/);
      }
    }
  });

  it('says only what its words need, never anything else the data carries', () => {
    for (const { name, to, notice } of notices) {
      // a sender's name comes along only where the notice is about them
      const more: Record<string, string> = notice.data!.fromName ? {} : { fromName: 'BAIT-NAME' };
      for (const locale of APP_LOCALE_CODES) expect(said({ ...notice, data: { ...notice.data!, ...more } }, to, locale), `${locale} ${name}`).not.toContain('BAIT');
    }
  });

  it('names nobody who asked to rejoin, and gives no reason a parent’s account may no longer supervise', () => {
    for (const locale of APP_LOCALE_CODES) {
      const lines = PUSH_COPY[locale].lines;
      expect(slots(lines.groupRequestOne.body + lines.groupRequestMany.body), locale).toEqual(['count', 'group', 'group']);
      expect(slots(lines.parentalEndedAccount.title + lines.parentalEndedAccount.body), locale).toEqual(['parent']);
    }
  });
});

describe('pushText for messages', () => {
  const inGroup = (what: string): Notification => ({
    category: 'messages',
    title: 'Koma Newrozê',
    body: 'Rojda: Silav!',
    data: { kind: 'group_message', groupId: 'g1', groupName: 'Koma Newrozê', fromUserId: someone, fromName: 'Rojda', what },
  });
  const direct = (what: string): Notification => ({
    category: 'messages',
    title: 'Rojda',
    body: 'Silav!',
    data: { kind: 'dm', fromUserId: someone, fromName: 'Rojda', username: 'rojda', what },
  });

  it('words a gift or a game in the reader’s language, titled by the group or the writer', () => {
    expect(pushText(inGroup('gift'), { userId: someone, locale: 'ku' })).toEqual({ title: 'Koma Newrozê', body: 'Rojda diyariyek şand 🎁' });
    const card = (message: ReturnType<typeof direct>, game: string) => ({ data: { ...message.data, game } as Record<string, string> });
    expect(pushText(card(inGroup('game'), 'impostor'), { userId: someone, locale: 'en' })).toEqual({ title: 'Koma Newrozê', body: 'Rojda: Xapînok. Who’s in? 🎮' });
    expect(pushText(card(direct('game'), 'quiz'), { userId: someone, locale: 'ku' })).toEqual({ title: 'Rojda', body: 'Şeva Pirsan. Tu dilîzî? 🎮' });
    expect(pushText(card(direct('game'), 'stories'), { userId: someone, locale: 'sv' })?.body).toBe('Berättelser. Är du med? 🎮');
    // a card from before the game was named keeps its own words
    expect(pushText(direct('game'), { userId: someone, locale: 'ku' })).toBeNull();
    // in Soranî and Arabic the Latin names are set apart, as every other name is
    expect(pushText(inGroup('gift'), { userId: someone, locale: 'ckb' })).toEqual({ title: '⁨Koma Newrozê⁩', body: '⁨Rojda⁩ دیارییەکی نارد 🎁' });
    expect(pushText(direct('gift'), { userId: someone, locale: 'ar' })).toEqual({ title: '⁨Rojda⁩', body: 'هدية لك 🎁' });
  });

  it('puts a friend’s words under the line, but never on a young reader’s lock screen', () => {
    const data = { kind: 'commented', fromUserId: someone, fromName: 'Rojda', words: 'Çi xweş e!' };
    expect(pushText({ data }, { userId: someone, locale: 'en' })).toEqual({ title: 'Rojda on your post 💬', body: 'Çi xweş e!' });
    expect(pushText({ data }, { userId: someone, locale: 'en', minor: true })).toEqual({ title: 'Rojda on your post 💬', body: 'Come and read it.' });
    expect(noticeText(data).body).toBe('Come and read it.');
    expect(pushText({ data: { kind: 'post_gift' } }, { userId: someone, locale: 'en' })?.title).toBe('A gift on your post 🎁');
  });

  it('is read at a glance where it is happy news', () => {
    const plain = /^(group|family|parental|plus)/;
    for (const locale of APP_LOCALE_CODES) {
      for (const key of PUSH_LINES.filter((k) => !plain.test(k))) {
        const { title, body } = PUSH_COPY[locale].lines[key];
        expect(title.replace('{name}', 'Zelal').length, `${locale} ${key}`).toBeLessThanOrEqual(42);
        expect(body.replace('{name}', 'Zelal').length, `${locale} ${key}`).toBeLessThanOrEqual(50);
      }
    }
  });

  it('never translates what a person wrote', () => {
    for (const locale of APP_LOCALE_CODES) {
      expect(pushText(inGroup('text'), { userId: someone, locale }), locale).toBeNull();
      expect(pushText(direct('text'), { userId: someone, locale }), locale).toBeNull();
    }
  });

  it('keeps a message’s words off a young reader’s lock screen and names only who wrote', () => {
    expect(pushText(direct('text'), { userId: someone, locale: 'en', minor: true })).toEqual({ title: 'Rojda', body: 'Sent you a message' });
    expect(pushText(inGroup('thanks'), { userId: someone, locale: 'ku', minor: true })).toEqual({ title: 'Koma Newrozê', body: 'Rojda peyamek şand' });
    for (const locale of APP_LOCALE_CODES) {
      const said = pushText(direct('text'), { userId: someone, locale, minor: true });
      expect(said?.body, locale).not.toContain('Silav');
    }
    // a gift or a game reads the same at every age
    expect(pushText(direct('gift'), { userId: someone, locale: 'en', minor: true })?.body).toBe('Sent you a gift 🎁');
  });
});
