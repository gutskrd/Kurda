import { describe, expect, it } from 'vitest';
import type { ApiClient } from '../api/client';
import type { RootNavigation } from '../navigation/rootStack';
import { followDeepLink, notificationText } from './followLink';
import { resolveDeepLink } from './inbox';
import { TRANSLATIONS, type TranslationKey } from '../i18n/translations';
import { interpolate } from '../i18n/format';

function fakes(routes: Record<string, unknown> = {}) {
  const went: Array<[string, unknown]> = [];
  const asked: string[] = [];
  const navigation = { navigate: (name: string, params?: unknown) => went.push([name, params]) } as unknown as RootNavigation;
  const answer = async (path: string) => {
    asked.push(path);
    return path in routes ? { ok: true, data: routes[path] } : { ok: false, error: { kind: 'client', status: 404, message: 'no' } };
  };
  const client = { get: answer, post: answer } as unknown as ApiClient;
  return { navigation, client, went, asked };
}

describe('followDeepLink', () => {
  it('opens another person’s profile as UserProfile, never the Profile tab', async () => {
    const f = fakes();
    await followDeepLink({ screen: 'Profile', params: { userId: 'u9' } }, f.navigation, f.client);
    expect(f.went).toEqual([['UserProfile', { userId: 'u9' }]]);
  });

  it('accepts an invite on the way and lands in the lobby the server names', async () => {
    const f = fakes({ '/play/invites/i1/accept': { game: 'wordle-battle', lobbyId: 'b1' } });
    await followDeepLink({ screen: 'PlayInvite', params: { inviteId: 'i1', game: 'wordle-battle', lobbyId: 'b1' } }, f.navigation, f.client);
    expect(f.went).toEqual([['WordleBattle', { id: 'b1' }]]);
  });

  it('still opens the game when the invite can no longer be accepted, which then says why', async () => {
    const f = fakes();
    await followDeepLink({ screen: 'PlayInvite', params: { inviteId: 'old', game: 'stories', lobbyId: 'g1' } }, f.navigation, f.client);
    expect(f.went).toEqual([['StoryGame', { id: 'g1' }]]);
  });

  it('opens a gift in the chat it came in, with the gift to unwrap (reports/deepLinks.ts)', async () => {
    const dm = resolveDeepLink({ kind: 'gift', chat: 'dm:2b7c4a10-0000-4000-8000-000000000002', giftId: 'gf1' });
    const group = resolveDeepLink({ kind: 'gift', chat: 'group:3c8d5b20-0000-4000-8000-000000000003', giftId: 'gf2' });
    expect(dm?.screen).toBe('Chat');
    expect(group?.screen).toBe('GroupThread');
    const f = fakes();
    await followDeepLink(dm!, f.navigation, f.client);
    await followDeepLink(group!, f.navigation, f.client);
    expect(f.went.map(([name]) => name)).toEqual(['Chat', 'GroupThread']);
    expect(f.went[0]![1]).toMatchObject({ userId: '2b7c4a10-0000-4000-8000-000000000002', openGift: 'gf1' });
    expect(f.went[1]![1]).toMatchObject({ groupId: '3c8d5b20-0000-4000-8000-000000000003', openGift: 'gf2' });
  });

  it('opens a screen it has no rule for by that screen’s own name', async () => {
    const f = fakes();
    await followDeepLink({ screen: 'MyReports' } as never, f.navigation, f.client);
    expect(f.went).toEqual([['MyReports', undefined]]);
  });
});

describe('notificationText', () => {
  const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key}(${Object.values(vars).join(',')})` : key);
  const invite = { title: 'Rojda invited you', body: 'Pêşbaziya Peyvan', data: { kind: 'play_invite', game: 'wordle-battle' } };

  it('keeps the server’s English line for English readers, and writes its own from the kind for everyone else', () => {
    expect(notificationText(invite, t as never, 'en')).toEqual({ title: 'Rojda invited you', body: 'Pêşbaziya Peyvan' });
    expect(notificationText(invite, t as never, 'ku')).toEqual({
      title: 'play.notification.inviteTitle',
      body: 'play.notification.inviteBody(games.battle.name)',
    });
    expect(notificationText({ title: 'x', body: 'y', data: { kind: 'gift' } }, t as never, 'de').title).toBe('play.notification.giftTitle');
    expect(notificationText({ title: 'Streak', body: 'Keep going', data: {} }, t as never, 'de')).toEqual({ title: 'Streak', body: 'Keep going' });
  });

  it('says how many gifts were given onto a post without naming them, or who gave them where the reader may not see', () => {
    const say = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.de[key], vars);
    const given = (data: Record<string, unknown>) =>
      notificationText({ title: 'A gift on your post', body: 'x', data: { kind: 'post_gift', sku: 'gift-gul', fromName: 'Rojda', ...data } }, say, 'de').title;
    expect(given({ quantity: '3' })).toBe('Rojda hat deinem Beitrag 3 Geschenke gemacht');
    expect(given({})).toBe('Rojda hat deinem Beitrag ein Geschenk gemacht');
    expect(given({ quantity: '3', fromName: undefined })).toBe('Dein Beitrag hat 3 Geschenke bekommen');
    expect(given({ fromName: undefined })).toBe('Dein Beitrag hat ein Geschenk bekommen');
    // a shop item given several at once is counted the same way
    expect(given({ quantity: '3', sku: 'bg_newroz' })).toBe('Rojda hat deinem Beitrag 3 Geschenke gemacht');
  });

  it('says a bird home with an answer as that, and a pen pal’s bird as before', () => {
    const T = '6f9b1c2e-1d2a-4b3c-8d4e-5f6a7b8c9d0e';
    const home = { title: 'Your bird came home', body: 'It brought an answer to your letter.', data: { kind: 'letter', threadId: T, how: 'home' } };
    expect(notificationText(home, t as never, 'ku')).toEqual({ title: 'letters.notify.homeTitle', body: 'letters.notify.homeBody' });
    expect(notificationText({ ...home, data: { kind: 'letter', threadId: T, how: 'window' } }, t as never, 'ku')).toEqual({
      title: 'letters.notify.title',
      body: 'letters.notify.body',
    });
    // From before `how`: a pen pal's letter.
    expect(notificationText({ ...home, data: { kind: 'letter', threadId: T } }, t as never, 'de').title).toBe('letters.notify.title');
    // The server writes in the reader's language, and an English reader keeps its line.
    expect(notificationText(home, t as never, 'en')).toEqual({ title: 'Your bird came home', body: 'It brought an answer to your letter.' });
  });

  it('opens the window with the bird named, as a push does', async () => {
    const T = '6f9b1c2e-1d2a-4b3c-8d4e-5f6a7b8c9d0e';
    const f = fakes();
    await followDeepLink(resolveDeepLink({ kind: 'letter', threadId: T })!, f.navigation, f.client);
    expect(f.went).toEqual([['Letters', { bird: T }]]);
  });
});

describe('progress notifications', () => {
  const t = (key: string, vars?: Record<string, string | number>) =>
    vars ? `${key}(${Object.entries(vars).map(([k, v]) => `${k}=${v}`).join(',')})` : key;

  it('goes to the badges page and to the league, on Rankings by XP this week', async () => {
    const f = fakes();
    await followDeepLink({ screen: 'Badges' }, f.navigation, f.client);
    await followDeepLink({ screen: 'Rankings' }, f.navigation, f.client);
    expect(f.went).toEqual([
      ['Badges', undefined],
      ['Rankings', { span: 'week' }],
    ]);
  });

  it('writes its own words for a badge, in the reader’s language, naming the badge from the catalogue', () => {
    const item = { title: 'A new badge', body: 'You earned Agir.', data: { kind: 'badge', key: 'agir', tier: '2' } };
    expect(notificationText(item, t as never, 'en')).toEqual({ title: 'A new badge', body: 'You earned Agir.' });
    expect(notificationText(item, t as never, 'de')).toEqual({ title: 'notifications.badge.title', body: 'notifications.badge.body(name=badges.agir.name)' });
  });

  it('does not name a secret, and bundles a day without one', () => {
    expect(notificationText({ title: '', body: '', data: { kind: 'badge', key: 'tire-rast' } }, t as never, 'tr').body).toBe('notifications.badge.secretBody');
    expect(notificationText({ title: '', body: '', data: { kind: 'badge', day: '2026-10-14' } }, t as never, 'tr').body).toBe('notifications.badge.dayBody');
  });

  it('says the league news calmly, naming the new league when it knows it', () => {
    expect(notificationText({ title: '', body: '', data: { kind: 'league_promotion', tier: 'cem' } }, t as never, 'ar').body).toBe(
      'notifications.leagueUp.body(tier=leagues.tier.cem)',
    );
    expect(notificationText({ title: '', body: '', data: { kind: 'league_promotion', tier: 'bronze' } }, t as never, 'ar').body).toBe(
      'notifications.leagueUp.bodyPlain',
    );
    expect(notificationText({ title: '', body: '', data: { kind: 'league_safe' } }, t as never, 'ckb').title).toBe('notifications.leagueSafe.title');
    expect(notificationText({ title: '', body: '', data: { kind: 'league_trophy' } }, t as never, 'ckb').title).toBe('notifications.leagueTrophy.title');
  });
});

describe('a friend’s visit to your garden', () => {
  const t = (key: string, vars?: Record<string, string | number>) =>
    vars ? `${key}(${Object.entries(vars).map(([k, v]) => `${k}=${v}`).join(',')})` : key;

  it('names the friend in the reader’s language and opens the garden', async () => {
    const watered = { title: 'Help in your garden', body: 'Rojîn came by and watered your garden.', data: { kind: 'garden_visit', what: 'watered', fromName: 'Rojîn' } };
    expect(notificationText(watered, t as never, 'en')).toEqual({ title: watered.title, body: watered.body });
    expect(notificationText(watered, t as never, 'ku')).toEqual({ title: 'notifications.gardenWatered.title', body: 'notifications.gardenWatered.body(name=Rojîn)' });
    const word = { ...watered, data: { kind: 'garden_visit', what: 'word', fromName: 'Rojîn' } };
    expect(notificationText(word, t as never, 'nl').title).toBe('notifications.gardenWord.title');
    const f = fakes();
    await followDeepLink(resolveDeepLink(word.data)!, f.navigation, f.client);
    expect(f.went).toEqual([['Garden', undefined]]);
  });

  it('keeps the server’s line when it cannot name the friend', () => {
    const item = { title: 'Help in your garden', body: 'Someone watered.', data: { kind: 'garden_visit', what: 'watered' } };
    expect(notificationText(item, t as never, 'de')).toEqual({ title: item.title, body: item.body });
  });
});

describe('news about a post, in the reader’s language', () => {
  it('names who let you in, commented, answered or reacted, and with what, and who asks you to make something together', () => {
    const news = (data: Record<string, unknown>) => ({ title: 'English', body: 'English.', data: { fromUserId: 'u2', fromName: 'Berîvan', ...data } });
    const say = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.de[key], vars);
    const of = (data: Record<string, unknown>) => notificationText(news(data), say, 'de').title;
    expect(of({ kind: 'let_in' })).toBe(say('notifications.letIn.title', { name: 'Berîvan' }));
    expect(of({ kind: 'commented' })).toBe(say('notifications.commented.title', { name: 'Berîvan' }));
    expect(of({ kind: 'answered' })).toBe(say('notifications.answered.title', { name: 'Berîvan' }));
    expect(of({ kind: 'joint_ask' })).toBe(say('notifications.jointAsked.title', { name: 'Berîvan' }));
    expect(of({ kind: 'joint_joined' })).toBe(say('notifications.jointJoined.title', { name: 'Berîvan' }));
    expect(of({ kind: 'joint_declined' })).toBe(say('notifications.jointDeclined.title', { name: 'Berîvan' }));
    expect(of({ kind: 'joint_posted' })).toBe(say('notifications.jointPosted.title', { name: 'Berîvan' }));
    expect(of({ kind: 'reacted', where: 'post', emoji: '😍' })).toContain('😍');
    expect(notificationText(news({ kind: 'reacted', where: 'day', emoji: 'now' }), say, 'de')).toEqual({
      title: say('notifications.reactedDay.title', { name: 'Berîvan', emoji: '🤳' }),
      body: say('notifications.reactedDay.body'),
    });
    expect(of({ kind: 'commented', fromName: '' })).toBe('English');
  });
});

describe('a mention, in the reader’s language', () => {
  const say = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.de[key], vars);
  const mentioned = (data: Record<string, unknown>) => ({ title: 'You were mentioned', body: 'Berîvan mentioned you.', data: { kind: 'mention', ...data } });

  it('names who it was and says where', () => {
    for (const where of ['post', 'comment', 'bio'] as const) {
      expect(notificationText(mentioned({ where, fromName: 'Berîvan' }), say, 'de')).toEqual({
        title: say('notifications.mention.title', { name: 'Berîvan' }),
        body: say(`notifications.mention.${where}`),
      });
    }
  });

  it('keeps the server’s line without a name', () => {
    expect(notificationText(mentioned({ where: 'post' }), say, 'de')).toEqual({ title: 'You were mentioned', body: 'Berîvan mentioned you.' });
  });
});

describe('learning together, in the reader’s language', () => {
  const say = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.de[key], vars);
  const from = { fromName: 'Berîvan', fromUserId: 'u2' };
  const ask = { title: 'Learn together', body: 'Berîvan asked you to learn together.', data: { kind: 'together_ask', circleId: 'c1', ...from } };
  const reached = { title: 'Goal reached together', body: 'Your circle reached this week’s goal.', data: { kind: 'together_reached', circleId: 'c1' } };
  const cheer = { title: 'A cheer for you', body: 'Berîvan cheered you on.', data: { kind: 'together_cheer', ...from } };

  it('names who asked or cheered, says a goal reached without a name, and keeps the server’s English line', () => {
    expect(notificationText(ask, say, 'de')).toEqual({
      title: say('notifications.togetherAsked.title'),
      body: say('notifications.togetherAsked.body', { name: 'Berîvan' }),
    });
    expect(notificationText(cheer, say, 'de').body).toBe(say('notifications.togetherCheered.body', { name: 'Berîvan' }));
    const goal = { title: say('notifications.togetherReached.title'), body: say('notifications.togetherReached.body') };
    expect(notificationText(reached, say, 'de')).toEqual(goal);
    expect(notificationText(ask, say, 'en')).toEqual({ title: ask.title, body: ask.body });
  });

  it('says a finished work in the reader’s language', () => {
    const built = { title: 'You built it together', body: 'What your circle was building is finished.', data: { kind: 'together_built', circleId: 'c1' } };
    expect(notificationText(built, say, 'de')).toEqual({ title: say('notifications.togetherBuilt.title'), body: say('notifications.togetherBuilt.body') });
  });

  it('keeps the server’s line for an ask or a cheer it cannot name', () => {
    const nameless = { ...cheer, data: { kind: 'together_cheer', fromName: '  ' } };
    expect(notificationText(nameless, say, 'de')).toEqual({ title: cheer.title, body: cheer.body });
    expect(notificationText({ ...ask, data: { kind: 'together_ask', circleId: 'c1' } }, say, 'ku')).toEqual({ title: ask.title, body: ask.body });
  });

  it('opens learning together from each, as a push does', async () => {
    const f = fakes();
    for (const item of [ask, reached, cheer]) await followDeepLink(resolveDeepLink(item.data)!, f.navigation, f.client);
    expect(f.went).toEqual([
      ['Together', undefined],
      ['Together', undefined],
      ['Together', undefined],
    ]);
  });
});

describe('a group’s news, in the reader’s language', () => {
  const say = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.de[key], vars);
  const news = (data: Record<string, unknown>) =>
    notificationText({ title: 'English', body: 'English line', data: { groupId: 'g1', groupName: 'Newroz', ...data } }, say, 'de');

  it('says what happened from what the server sends beside its English line', () => {
    const removed = { title: 'Aus einer Gruppe entfernt', body: 'Du wurdest aus Newroz entfernt. Ein Admin kann dich wieder hinzufügen.' };
    expect(news({ kind: 'group_removed' })).toEqual(removed);
    // A line written while groups could still be open reads the same now that none is.
    expect(news({ kind: 'group_removed', privacy: 'open' })).toEqual(removed);
    expect(news({ kind: 'group_banned', duration: '7d', reason: 'Spam' }).body).toBe('Du wurdest für eine Woche in Newroz gesperrt. Grund: Spam. Du kannst um Rückkehr bitten.');
    expect(news({ kind: 'group_request', count: '3' }).body).toBe('3 Personen möchten zurück in Newroz.');
    expect(news({ kind: 'group_request_approved', rejoined: 'true' }).body).toBe('Du bist wieder in Newroz.');
    // Let back but not put back in: nobody comes into a group by themselves.
    expect(news({ kind: 'group_request_approved', rejoined: 'false' }).body).toBe('Ein Admin kann dich wieder zu Newroz hinzufügen.');
    expect(news({ kind: 'group_request_approved', rejoined: 'false', privacy: 'open' }).body).toBe('Ein Admin kann dich wieder zu Newroz hinzufügen.');
    expect(news({ kind: 'group_request_declined', closed: 'true' }).body).toBe(
      'Deine Anfrage, zu Newroz zurückzukommen, wurde nicht angenommen. Die Admins nehmen für diese Gruppe keine Anfragen mehr von dir an.',
    );
    expect(news({ kind: 'group_request_declined', until: '2026-11-05T10:00:00.000Z' }).body).toMatch(
      /^Deine Anfrage, zu Newroz zurückzukommen, wurde nicht angenommen\. Du kannst am .+ wieder anfragen\.$/,
    );
  });

  it('keeps the server’s line when it cannot say it better', () => {
    expect(notificationText({ title: 'English', body: 'English line', data: { kind: 'group_banned', groupId: 'g1' } }, say, 'de')).toEqual({
      title: 'English',
      body: 'English line',
    });
    expect(news({ kind: 'group_banned', duration: 'forever' })).toEqual({ title: 'English', body: 'English line' });
  });

  it('opens the group by its name, for someone it is still shown to', () => {
    expect(resolveDeepLink({ kind: 'group_banned', groupId: 'g1', groupName: 'Newroz' })).toEqual({ screen: 'GroupThread', params: { groupId: 'g1', name: 'Newroz' } });
    // Removed, they are out of it: the line is read where it is and opens nothing that would only say "not found".
    expect(resolveDeepLink({ kind: 'group_removed', groupId: 'g1', groupName: 'Newroz' })).toBeNull();
  });
});

it('says the team’s free username change in the reader’s language', () => {
  const say = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.de[key], vars);
  const told = notificationText({ title: 'A free username change', body: 'x', data: { kind: 'username_ticket' } }, say, 'de');
  expect(told).toEqual({ title: say('notifications.usernameTicket.title'), body: say('notifications.usernameTicket.body') });
});

it('says in the reader’s language that the team corrected their details, or is moving their account', () => {
  const say = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.ckb[key], vars);
  const told = (kind: string) => notificationText({ title: 'x', body: 'x', data: { kind } }, say, 'ckb');
  expect(told('details_corrected')).toEqual({ title: say('notifications.detailsCorrected.title'), body: say('notifications.detailsCorrected.body') });
  expect(told('email_moving')).toEqual({ title: say('notifications.emailMoving.title'), body: say('notifications.emailMoving.body') });
});

describe('Hevalo+ reminders, in the reader’s language', () => {
  const say = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.de[key], vars);
  const at = '2026-12-20T10:00:00.000Z';
  const date = new Date(at).toLocaleDateString('de', { day: 'numeric', month: 'long', year: 'numeric' });
  const ends = { title: 'Your free week ends soon', body: 'Cancel before then.', data: { kind: 'plus_trial_ends', at, plan: 'yearly', platform: 'ios' } };
  const renews = { title: 'Your Hevalo+ year renews soon', body: 'Nothing to do.', data: { kind: 'plus_renews', at, plan: 'yearly', platform: 'android' } };
  const half = { ...renews, data: { ...renews.data, plan: 'halfyear' } };
  const yearly = { title: 'Your Hevalo+ renews every month', body: 'A note.', data: { kind: 'plus_anniversary', at, plan: 'monthly', platform: 'ios' } };

  it('says the day in the reader’s own words, and keeps the server’s line when the day is missing', () => {
    expect(notificationText(ends, say, 'de')).toEqual({ title: say('notifications.plusTrialEnds.title', { date }), body: say('notifications.plusTrialEnds.body') });
    expect(notificationText(renews, say, 'de')).toEqual({ title: say('notifications.plusRenews.title', { date }), body: say('notifications.plusRenews.body') });
    expect(notificationText(half, say, 'de')).toEqual({ title: say('notifications.plusRenewsHalf.title', { date }), body: say('notifications.plusRenews.body') });
    expect(notificationText(yearly, say, 'de')).toEqual({ title: say('notifications.plusAnniversary.title', { date }), body: say('notifications.plusAnniversary.body') });
    const dateless = { ...ends, data: { kind: 'plus_trial_ends', at: 'soon' } };
    expect(notificationText(dateless, say, 'de')).toEqual({ title: ends.title, body: ends.body });
  });

  it('words the note after a first week-long streak, and opens Hevalo+ leading with the streak', async () => {
    const week = { title: 'Seven days in a row', body: 'A whole week.', data: { kind: 'plus_week' } };
    expect(notificationText(week, say, 'de')).toEqual({ title: say('notifications.plusWeek.title'), body: say('notifications.plusWeek.body') });
    const f = fakes();
    await followDeepLink(resolveDeepLink(week.data)!, f.navigation, f.client);
    expect(f.went).toEqual([['Plus', { from: 'week' }]]);
  });

  it('opens Hevalo+, where the plan is managed, as a push does', async () => {
    const f = fakes();
    for (const item of [ends, renews, yearly]) await followDeepLink(resolveDeepLink(item.data)!, f.navigation, f.client);
    expect(f.went).toEqual([
      ['Plus', undefined],
      ['Plus', undefined],
      ['Plus', undefined],
    ]);
  });
});
