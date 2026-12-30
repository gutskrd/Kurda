/**
 * The people side of the app, registered in four steps at their places in `buildApp`: accounts and sign-in; friends,
 * moderation and reports, profiles, groups, the library and picture posts; notification settings, parental controls and
 * families; and the live layer of realtime, chats, letters and the multiplayer games.
 */
import fastifyWebsocket from '@fastify/websocket';
import type { FastifyInstance } from 'fastify';
import type { Registry } from 'prom-client';
import { registerAchievementRoutes } from '../achievements/routes.js';
import { AchievementsService } from '../achievements/service.js';
import { registerActivityRoutes } from '../activity/routes.js';
import type { ActivityService } from '../activity/service.js';
import { registerAntibotRoutes } from '../antibot/routes.js';
import { BotDetectionService } from '../antibot/service.js';
import { registerPhoneVerificationRoutes } from '../auth/phone-routes.js';
import { PhoneVerificationService } from '../auth/phone-verification-service.js';
import { registerAuthRoutes, type ConsoleSignIn } from '../auth/routes.js';
import type { SessionCache } from '../auth/session-cache.js';
import { StubSmsSender } from '../auth/sms.js';
import type { BadgeService } from '../badges/service.js';
import { ChatBackgrounds, registerChatBackgroundRoutes } from '../chat/backgrounds.js';
import { MessagePushes } from '../chat/message-push.js';
import { registerChatRoutes, registerChatUnreadRoute } from '../chat/routes.js';
import { registerChatVoiceRoutes } from '../chat/voices.js';
import { ChatService } from '../chat/service.js';
import { registerTypingSocket } from '../chat/typing.js';
import type { AppConfig } from '../config/env.js';
import { registerCopyright } from '../copyright/wire.js';
import type { EarnService } from '../earn/service.js';
import { ChildService } from '../family/children.js';
import { PairingWatch } from '../family/pairing-watch.js';
import { registerFamilyRoutes } from '../family/routes.js';
import { FamilyService } from '../family/service.js';
import { ChildSessions } from '../family/sessions.js';
import { registerFeedRoutes } from '../feed/routes.js';
import { registerHomeRoutes } from '../feed/homeRoutes.js';
import { registerFriendRoutes } from '../friends/routes.js';
import type { FriendService } from '../friends/service.js';
import { GdprService } from '../gdpr/service.js';
import { registerGroupChatRoutes } from '../groups/chat-routes.js';
import { GroupChatService, groupRoom } from '../groups/chat-service.js';
import { registerGroupRoutes } from '../groups/routes.js';
import { GroupService } from '../groups/service.js';
import { registerImageInteractionRoutes } from '../images/interaction-routes.js';
import { registerImageReportRoutes } from '../images/report-routes.js';
import { registerImagePostRoutes } from '../images/routes.js';
import { createQueueConnection } from '../jobs/queue.js';
import { makePushSendJob, pushRecorded } from '../jobs/push-jobs.js';
import { mayDraw, registerJointLive } from '../joint/live.js';
import { setJointNews } from '../joint/news.js';
import { registerJointRoutes } from '../joint/routes.js';
import { JointService } from '../joint/service.js';
import { registerFavouriteStickerRoutes } from '../letters/favourite-stickers.js';
import { OwnStickers } from '../stickers/own.js';
import { registerOwnStickerRoutes } from '../stickers/routes.js';
import { registerLetterRoutes } from '../letters/routes.js';
import { LetterService } from '../letters/service.js';
import { registerLibraryCommentRoutes } from '../library/comment-routes.js';
import { registerFirstPostRoutes } from '../library/first-post-routes.js';
import { registerLibraryReportRoutes } from '../library/report-routes.js';
import { registerLibraryRoutes } from '../library/routes.js';
import { LibraryService } from '../library/service.js';
import { PostGate } from '../trust/post-gate.js';
import { LibraryCommentService } from '../library/comment-service.js';
import type { MaintenanceService } from '../maintenance/service.js';
import { mediaLimits } from '../media/mediaLimits.js';
import { registerImageUploadParser } from '../media/uploadParser.js';
import { registerAiModerationRoutes, registerImageModerationRoutes } from '../moderation/ai-routes.js';
import { AiModerationService } from '../moderation/ai-service.js';
import { registerModerationRoutes } from '../moderation/routes.js';
import { ModerationService } from '../moderation/service.js';
import { registerModeration, type ModerationKit } from '../moderation/wire.js';
import { registerMultiplayerRoutes } from '../mp/routes.js';
import type { InboxService } from '../notifications/inbox-service.js';
import { registerInboxRoutes } from '../notifications/inbox-routes.js';
import type { NotificationPrefsService } from '../notifications/prefs-service.js';
import { progressNotices } from '../notifications/progress-notices.js';
import { registerNotificationRoutes } from '../notifications/routes.js';
import { StreakReminderService } from '../notifications/streak-reminder-service.js';
import { setParentalMail, setParentalPush } from '../parental/notices.js';
import { registerParentalRoutes } from '../parental/routes.js';
import { ParentalService } from '../parental/service.js';
import type { PlayEvents } from '../play/events.js';
import { registerPushRoutes } from '../push/routes.js';
import type { PushService } from '../push/service.js';
import type { DeviceTokenService } from '../push/tokens-service.js';
import type { RateLimitStore } from '../ratelimit/store.js';
import { LocalRoomBus, RedisRoomBus } from '../realtime/bus.js';
import { MAX_CLIENT_MESSAGE_BYTES, RealtimeGateway } from '../realtime/gateway.js';
import { MemoryKV, RedisKV } from '../realtime/kv.js';
import { endedSessions } from '../realtime/sessions.js';
import { RojFaces } from '../roj/faces.js';
import { registerRojRoutes } from '../roj/routes.js';
import { registerVideoAdminRoutes } from '../roj/video-admin.js';
import { registerCollectionRoutes } from '../social/collection-routes.js';
import { registerPostReactionRoutes } from '../social/post-reaction-routes.js';
import { setFriendNews } from '../social/friend-news.js';
import { setMentionNews } from '../social/mentions.js';
import { registerSocialRoutes } from '../social/routes.js';
import { SocialService } from '../social/service.js';
import { registerStoryGameRoutes } from '../story-games/routes.js';
import { registerTagRoutes } from '../tags/routes.js';
import type { GardenService } from '../garden/service.js';
import { TrustService } from '../trust/service.js';
import { registerUserRoutes } from '../users/routes.js';
import { registerWalletRoutes } from '../wallet/routes.js';
import type { WalletService } from '../wallet/service.js';
import type { XpService } from '../xp/service.js';
import type { BuildAppOptions } from '../app.js';

/** Sign-in and phone verification, the account's own routes, achievements and the wallet. */
export function registerAccounts(
  app: FastifyInstance,
  config: AppConfig,
  deps: { consoleSignIn: ConsoleSignIn | undefined; wallet: WalletService; earn: EarnService; activity: ActivityService },
): { achievements: AchievementsService } {
  registerAuthRoutes(app, config, deps.consoleSignIn);
  // Optional phone verification raises trust and is exported and deleted with the account. No text provider is wired, so
  // production leaves the routes out rather than answer "sent" for texts that never go; a real provider, when one comes,
  // needs a day's ceiling like email's (email/send-limits.ts), since each code is a paid text.
  if (config.NODE_ENV !== 'production') registerPhoneVerificationRoutes(app, new PhoneVerificationService(app.db, { sms: new StubSmsSender() }));
  // The shared raw-image body parser for every through-server upload.
  registerImageUploadParser(app, mediaLimits(config).maxUploadBytes);
  registerUserRoutes(app, config, deps.wallet);
  registerAchievementRoutes(app, deps.earn, deps.activity);
  // The old achievements: only the tournament win still awards one; lessons, practice, Peyvok and Stories report to the
  // badges.
  const achievements = new AchievementsService(app.db, deps.earn, deps.activity);
  registerWalletRoutes(app);
  return { achievements };
}

export interface Community {
  moderationKit: ModerationKit;
  groups: GroupService;
  trust: TrustService;
  aiMod: AiModerationService;
}

/** Friends, reports and moderation, copyright notices, profiles and the feed, the library, picture posts, tags and groups. */
export function registerCommunity(
  app: FastifyInstance,
  config: AppConfig,
  options: BuildAppOptions,
  deps: { metricsRegistry: Registry; friends: FriendService; activity: ActivityService; gardens: GardenService; push: PushService },
): Community {
  const { friends } = deps;
  registerFriendRoutes(app, friends);
  // Reports, cases, sanctions and appeals: one report service behind every report button.
  const moderationKit = registerModeration(app, config, { ...options.moderation, registry: deps.metricsRegistry });
  // Copyright notices from the public /copyright page land in the same queue.
  registerCopyright(app, config, options.copyright);
  const social = new SocialService(app.db, friends);
  registerSocialRoutes(app, social, { reports: moderationKit.reports, gardens: deps.gardens });
  // A profile's icons and gifts, behind the same gate as the profile.
  registerCollectionRoutes(app, social);
  registerActivityRoutes(app, deps.activity);
  // one wall for stories, poems and pictures — public, like the pages it replaces
  registerFeedRoutes(app);

  // Groups: ownerless groups are healed after account deletions, and removals, bans and requests to come back are
  // notifications pushed after the change commits.
  const groups = new GroupService(app.db, { push: pushRecorded(deps.push, app.jobs), log: app.log });
  // Trust levels, velocity caps and spam auto-moderation.
  const trust = new TrustService(app.db, { redis: app.redis });
  // Automated content moderation: a spam and scam heuristic by default, provider-pluggable, feeding the review queue.
  const aiMod = new AiModerationService(app.db);
  registerAiModerationRoutes(app, aiMod);
  // The older "Automated flags" image routes, decided through the same picture checks as the Picture checks page.
  registerImageModerationRoutes(app, moderationKit.pictures.checks, moderationKit.pictures);
  // Behavioural bot detection: scoring, the human check and ledger reversal.
  registerAntibotRoutes(app, new BotDetectionService(app.db), config);
  // The community library: stories and poems, with text screened by automated moderation, and staff takedowns decided as
  // cases. A drawing on a post's paper is checked as any picture is before readers see it.
  registerLibraryRoutes(app, new LibraryService(app.db, { pictures: moderationKit.pictures }), aiMod, trust, moderationKit.cases);
  // Threaded comments on library posts.
  registerLibraryCommentRoutes(app, new LibraryCommentService(app.db, moderationKit.pictures), aiMod, trust);
  // A newcomer's first post that nobody has answered, for a named person at Hevalo to answer.
  registerFirstPostRoutes(app);
  // Library reports into the shared moderation queue.
  registerLibraryReportRoutes(app, moderationKit.reports);
  // Community image posts, with the cost-safe through-server upload.
  registerImagePostRoutes(app, config, undefined, aiMod, trust);
  // Reactions and threaded comments on image posts, trust-gated and screened like library comments.
  registerImageInteractionRoutes(app, undefined, undefined, aiMod, trust);
  // Image post reports into the shared moderation queue.
  registerImageReportRoutes(app, moderationKit.reports);
  // User tags: main-tag precedence and claimable tags.
  registerTagRoutes(app);
  registerGroupRoutes(app, groups, trust, config, aiMod);
  return { moderationKit, groups, trust, aiMod };
}

/**
 * Notification settings, the inbox and push; parental controls (a parent's link to a teen, the teen's limits and the
 * minutes beat); and families with the profiles parents make for children. Also the streak reminders, sent hourly by
 * the sweeps (jobs/sweeps.ts).
 */
export function registerNotificationsAndFamilies(
  app: FastifyInstance,
  config: AppConfig,
  deps: {
    metricsRegistry: Registry;
    deviceTokens: DeviceTokenService;
    notificationPrefs: NotificationPrefsService;
    push: PushService;
    inbox: InboxService;
    publicUrl: (key: string) => string | null;
  },
): { children: ChildService; streakReminders: StreakReminderService } {
  const { push, inbox, publicUrl } = deps;
  registerNotificationRoutes(app, deps.notificationPrefs);
  registerInboxRoutes(app, inbox);
  registerPushRoutes(app, deps.deviceTokens, push, inbox);
  // A parent's notices go through the inbox and push like any other, and they get emails when a teen asks to leave and
  // when the link ends.
  setParentalPush(pushRecorded(push, app.jobs));
  setParentalMail(app.jobs ?? null);
  // so do the notices of who was mentioned where
  setMentionNews({ pool: app.db, push: progressNotices({ inbox, push, jobs: app.jobs }).push, log: app.log });
  // and the news of friends: who follows, what they share, who answers or reacts
  setFriendNews({ pool: app.db, inbox, push, jobs: app.jobs, redis: app.hasDecorator('redis') ? app.redis : null, log: app.log });
  registerParentalRoutes(
    app,
    new ParentalService(app.db, {
      push: pushRecorded(push, app.jobs),
      jobs: app.jobs,
      publicUrl,
      log: app.log,
    }),
  );

  // A family's members and board, the profiles parents make for children, and the ways a child is signed in; the daily
  // upkeep (jobs/sweeps.ts) tells a parent of a 13th birthday and lets an unused profile go.
  const families = new FamilyService(app.db, { publicUrl });
  const familyGdpr = new GdprService(app.db, { storage: app.storage, jobs: app.jobs, log: app.log });
  const children = new ChildService(app.db, {
    jobs: app.jobs ?? null,
    gdpr: familyGdpr,
    config,
    publicUrl,
    log: app.log,
  });
  families.useChildren(children);
  const pairingWatch = new PairingWatch({ redis: app.hasDecorator('redis') ? app.redis : null, log: app.log, registry: deps.metricsRegistry });
  registerFamilyRoutes(app, config, { families, children, sessions: new ChildSessions(app.db, config), gdpr: familyGdpr, pairingWatch });

  // Personalized streak reminders, by local time.
  const streakReminders = new StreakReminderService(app.db, {
    enqueue: async (reminders) => {
      // job path records to the inbox in the worker; inline path records here
      if (app.jobs) await app.jobs.enqueueMany(makePushSendJob(push), reminders);
      else {
        for (const { userId, notification } of reminders) {
          await inbox.record(userId, notification);
          await push.deliver(userId, notification);
        }
      }
    },
  });
  return { children, streakReminders };
}

export interface LiveSocial {
  realtime: RealtimeGateway;
  moderation: ModerationService;
  messagePushes: MessagePushes;
  groupChat: GroupChatService;
  storyGames: ReturnType<typeof registerStoryGameRoutes>;
  multiplayer: ReturnType<typeof registerMultiplayerRoutes>;
}

/**
 * The realtime gateway (several nodes with Redis, one without), chat moderation, direct and group chats, Roj, letters, and
 * the story and multiplayer games, whose long-polls are woken across instances over the room bus.
 */
export function registerLiveSocial(
  app: FastifyInstance,
  config: AppConfig,
  options: BuildAppOptions,
  deps: Community & {
    friends: FriendService;
    gardens: GardenService;
    push: PushService;
    inbox: InboxService;
    wallet: WalletService;
    xp: XpService;
    badges: BadgeService;
    playEvents: PlayEvents;
    sessions: SessionCache | null;
    rateLimits: RateLimitStore;
    maintenance: MaintenanceService;
  },
): LiveSocial {
  const { moderationKit, friends, push, badges, trust, aiMod } = deps;
  const kv = app.redis ? new RedisKV(app.redis) : new MemoryKV();
  const bus = app.redis
    ? new RedisRoomBus(app.redis, createQueueConnection(config))
    : new LocalRoomBus();
  // a socket stops when its session does: signed out, a new password, a ban (realtime/sessions.ts)
  const realtime = new RealtimeGateway(kv, bus, { sessionsEnded: endedSessions(app.db), ...options.gateway });
  app.decorate('realtime', realtime);
  // a client message is a few dozen bytes; the library's default limit is 100 MiB
  app.register(fastifyWebsocket, { options: { maxPayload: MAX_CLIENT_MESSAGE_BYTES } });
  app.register(async (scoped) => {
    realtime.registerRoutes(scoped);
  });

  // Chat moderation: profanity filter, reports and escalation mutes.
  const moderation = new ModerationService(app.db, { reports: moderationKit.reports });
  registerModerationRoutes(app, moderation);

  // Direct messages: sent over HTTP, pushed and acknowledged over the WebSocket; a message to a friend moves the Name badge.
  // Messages, direct and in groups, reach phones once they are live, a busy chat at most once a minute; they stay out of
  // the notification list, which the chats' own unread counts make needless (chat/message-push.ts).
  const messagePushes = new MessagePushes(app.db, {
    send: async (pushes) => {
      if (app.jobs) return app.jobs.enqueueMany(makePushSendJob(push), pushes.map((p) => ({ ...p, recorded: true })));
      await Promise.all(pushes.map((p) => push.deliver(p.userId, p.notification)));
    },
    ...(app.redis ? { firstIn: async (key: string, ms: number) => (await app.redis.set(key, '1', 'PX', ms, 'NX')) === 'OK' } : {}),
    log: app.log,
  });
  const chat = new ChatService(
    app.db,
    friends,
    { notifyUser: (uid, ev) => realtime.notifyUser(uid, ev as never) },
    moderation,
    badges,
    messagePushes,
    app.log,
  );
  // The faces people react with, here on messages; days and posts make their own from the same table.
  const faces = new RojFaces(app.db, { pictures: moderationKit.pictures, storage: () => (app.hasDecorator('storage') ? (app.storage ?? null) : null), log: app.log });
  // The background of a chat, which everybody in it sees and hears of at once.
  const backgrounds = new ChatBackgrounds(app.db, {
    pictures: moderationKit.pictures,
    storage: () => (app.hasDecorator('storage') ? (app.storage ?? null) : null),
    assertCanPost: (groupId, userId) => groupChat.assertCanPost(groupId, userId),
    live: { user: (uid, ev) => realtime.notifyUser(uid, ev as never), group: (id, ev) => realtime.publish(groupRoom(id), ev as never) },
    log: app.log,
  });
  // Voice messages, in direct chats and groups: where a recording goes, and who may listen to it.
  const voices = registerChatVoiceRoutes(app, config);
  registerChatRoutes(app, chat, { faces, backgrounds, voices, trust, aiMod });

  // Roj: what someone shares of their day with their friends for twenty-four hours, and the memories they keep of it.
  const { roj, videos } = registerRojRoutes(app, config, {
    moderation, pictures: moderationKit.pictures, trust, aiMod, garden: (id) => deps.gardens.glimpse(id), videoTool: options.moderation?.videoTool,
  });
  registerVideoAdminRoutes(app, videos, moderationKit);
  // Home on the phone: the wall's posts as pages, and now and then somebody's day between them.
  registerHomeRoutes(app, { days: (readerId, ids, publicUrl) => roj.some(readerId, ids, publicUrl) });
  // The same faces as reactions on posts.
  registerPostReactionRoutes(app, { pictures: moderationKit.pictures });

  // Letters by bird: pen pals in Kurdish, met by sending a bird out, within an age band (letters/service.ts).
  const letterService = new LetterService(app.db, {
    moderation,
    inbox: deps.inbox,
    push: pushRecorded(push, app.jobs),
    // an open window or correspondence hears of every change as it happens, and reads the page again
    realtime: { notifyUser: (uid, ev) => realtime.notifyUser(uid, ev as never) },
    log: app.log,
    wallet: deps.wallet,
    // a drawing is checked as any picture is before the letter is delivered
    pictures: moderationKit.pictures,
  });
  registerLetterRoutes(app, letterService);
  const ownStickers = new OwnStickers(app.db, { pictures: moderationKit.pictures, storage: () => (app.hasDecorator('storage') ? (app.storage ?? null) : null), log: app.log });
  registerFavouriteStickerRoutes(app, app.db, ownStickers);
  registerOwnStickerRoutes(app, config, ownStickers);
  // and once a person approves it, its reader hears of it the way any letter's reader does
  moderationKit.pictures.useLetters(letterService);

  // Posts several people make at once: what they lay is kept over HTTP, and what moves is passed on over the live connection.
  setJointNews(realtime);
  registerJointLive(realtime, (session) => mayDraw(app.db, session));
  const joint = new JointService(app.db, {
    library: new LibraryService(app.db, { pictures: moderationKit.pictures }),
    gate: new PostGate(trust, aiMod, app.log),
    publicUrl: (key) => (app.hasDecorator('storage') && app.storage ? app.storage.publicUrl(key) : null),
    storage: () => (app.hasDecorator('storage') ? (app.storage ?? null) : null),
    realtime,
    pictures: moderationKit.pictures,
    moderation,
    notices: progressNotices({ inbox: deps.inbox, push, jobs: app.jobs }),
    log: app.log,
  });
  registerJointRoutes(app, joint);
  friends.onBlocked((blocker, blocked) => joint.onBlock(blocker, blocked));
  friends.onUnfriended((user, other) => joint.onUnfriend(user, other));

  // Group chat: per-group room fan-out over the bus, with moderation.
  const groupChat = new GroupChatService(
    app.db,
    deps.groups,
    { publish: (r, ev) => realtime.publish(r, ev as never), invite: (r, uid, ttl) => realtime.invite(r, uid, ttl) },
    moderation,
    messagePushes,
  );
  registerGroupChatRoutes(app, groupChat, { faces, backgrounds, voices, trust });
  // Typing pings over the live connection, under the routes' checks; the routes stay for when it is down.
  const { sessions, maintenance } = deps;
  registerTypingSocket(realtime, {
    db: app.db,
    ...(sessions ? { readSession: sessions.read } : {}),
    chat,
    groupChat,
    limits: deps.rateLimits,
    offline: async () => (await maintenance.notice()) !== null,
    security: app.securityLog,
    log: app.log,
  });
  // The badges' unread counts, direct and group, without the conversation list.
  registerChatUnreadRoute(app, chat, groupChat);
  registerChatBackgroundRoutes(app, backgrounds);

  // Story games: Postgres holds the game, and long-polls are woken across instances over the room bus.
  const storyGames = registerStoryGameRoutes(app, { bus, xp: deps.xp, milestones: badges, friends });
  // The multiplayer learning games: one engine and set of tables, long-polls woken over the bus, free text through the
  // chat pipeline, and `play_changed` on every change.
  const multiplayer = registerMultiplayerRoutes(app, {
    bus,
    xp: deps.xp,
    freeText: { moderation, trust, aiMod },
    onChange: (game, id, o) => deps.playEvents.changed(game, id, o),
    friends,
  });
  return { realtime, moderation, messagePushes, groupChat, storyGames, multiplayer };
}
