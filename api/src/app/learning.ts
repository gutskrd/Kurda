/**
 * The learning side of the app, registered in three steps at their places in `buildApp`: XP, leagues and badges; the
 * lessons, practice, daily rewards and the learning games; and the content staff make for them (recordings, stories,
 * lessons) with the starter content seeded at start.
 */
import type { FastifyInstance } from 'fastify';
import { PLUS_ON_SALE } from '@kurda/shared';
import type { ActivityService } from '../activity/service.js';
import { registerDictionaryImportRoutes } from '../admin/dictionary-import-routes.js';
import { registerGameContentRoutes } from '../admin/game-content-routes.js';
import { registerAdminRoutes } from '../admin/routes.js';
import type { AdminTotpService } from '../admin/totp-service.js';
import { registerAlphabetAudioRoutes } from '../alphabet/routes.js';
import { createProgression, type Progression } from '../badges/progression.js';
import { registerBadgeRoutes } from '../badges/routes.js';
import { registerBookRoutes } from '../books/routes.js';
import { registerCertificateRoutes } from '../certificates/routes.js';
import type { AppConfig } from '../config/env.js';
import { registerContentAdminRoutes } from '../content/admin-routes.js';
import { ContentAdminService } from '../content/admin-service.js';
import { RoadChapterWatch } from '../content/road-chapters.js';
import { seedRoadLessons } from '../content/road-seed.js';
import { registerLessonRoutes } from '../content/routes.js';
import { seedStarterLessons } from '../content/starter-lessons.js';
import { registerCourseMapRoutes } from '../coursemap/routes.js';
import { registerDictionaryRoutes } from '../dictionary/routes.js';
import type { EarnService } from '../earn/service.js';
import { registerRaceRoutes } from '../game/race-routes.js';
import { seedRaceTexts } from '../game/race-texts-seed.js';
import { registerRhymeMatchRoutes } from '../game/rhyme-match-routes.js';
import { registerRhymeRoutes } from '../game/rhyme-routes.js';
import { registerWordleBattleRoutes } from '../game/wordle-battle-routes.js';
import { registerWordleRoutes } from '../game/wordle-routes.js';
import { seedDetectiveCases } from '../games/detective-cases.js';
import { supersedeImpostorStarters } from '../games/impostor-deck.js';
import { refreshLessonSentences } from '../games/lesson-sentences.js';
import { seedLittleTexts } from '../games/little-texts.js';
import { seedMemoryThiefDeck } from '../games/memory-thief-deck.js';
import { registerLearnGameRoutes } from '../games/routes.js';
import { seedStarterLibrary } from '../games/starter-library.js';
import { seedStarterGameContent } from '../games/starters.js';
import { registerDailyGoalRoutes } from '../goals/routes.js';
import { purchasesOff } from '../iap/verifier.js';
import { badgeNotices } from '../jobs/badge-jobs.js';
import { registerPathJumpRoutes } from '../jump/routes.js';
import { LeaderboardService } from '../leaderboards/service.js';
import { registerLeaderboardRoutes } from '../leaderboards/routes.js';
import { registerLeagueRoutes } from '../leagues/routes.js';
import { registerReactionRoutes } from '../lessonaudio/reactions.js';
import { registerLessonAudioRoutes } from '../lessonaudio/routes.js';
import { seedStarterLore } from '../lore/starters.js';
import { registerMediaRoutes } from '../media/routes.js';
import { registerVoiceRoutes } from '../media/voice-routes.js';
import type { InboxService } from '../notifications/inbox-service.js';
import { progressNotices } from '../notifications/progress-notices.js';
import { registerPlacementRoutes } from '../placement/routes.js';
import { PlayEvents } from '../play/events.js';
import { registerMembersBoxRoutes } from '../plus/routes.js';
import { registerPracticeRoutes } from '../practice/routes.js';
import type { PushService } from '../push/service.js';
import { DailyQuestService } from '../quests/service.js';
import { registerPotionRoutes } from '../potions/routes.js';
import { registerDailyQuestRoutes } from '../quests/routes.js';
import { registerRankRoutes } from '../ranks/routes.js';
import { registerRecordingRoutes } from '../recording/routes.js';
import { registerReviewRoutes } from '../review/routes.js';
import { DailyRewardService } from '../rewards/service.js';
import { registerDailyRewardRoutes } from '../rewards/routes.js';
import { registerRoadRoutes } from '../road/routes.js';
import { registerRecordingVoiceRoutes } from '../speakers/routes.js';
import { registerStoryAdminRoutes } from '../stories/admin-routes.js';
import { StoryAdminService } from '../stories/admin-service.js';
import { seedStarterStories } from '../stories/import.js';
import { registerStoryRoutes } from '../stories/routes.js';
import { StoriesService } from '../stories/service.js';
import { StreakService } from '../streaks/service.js';
import { registerStreakRoutes } from '../streaks/routes.js';
import { registerGardenRoutes } from '../garden/routes.js';
import type { FriendService } from '../friends/service.js';
import { registerTogetherRoutes } from '../together/routes.js';
import { TogetherService } from '../together/service.js';
import { GardenVisits } from '../garden/visits.js';
import type { GardenService } from '../garden/service.js';
import type { WalletService } from '../wallet/service.js';
import type { BuildAppOptions } from '../app.js';
import { bustGames } from '../games/availability.js';

/**
 * Learning Leagues and badges. Learning XP joins the week's group; the week is settled on Monday and small groups merged
 * on Wednesday (jobs/sweeps.ts). Badges are counted from what happened and told through the list, a realtime
 * `badge_unlocked` (the gateway is looked up later, since it is set up further down) and one push a day.
 */
export function registerProgression(
  app: FastifyInstance,
  config: AppConfig,
  deps: { earn: EarnService; activity: ActivityService; push: PushService; inbox: InboxService },
): Progression {
  const { push, inbox } = deps;
  const notices = progressNotices({ inbox, push, jobs: app.jobs });
  const progression = createProgression(app.db, {
    earn: deps.earn,
    activity: deps.activity,
    notices,
    badgeNotices: (badgeService) =>
      badgeNotices({
        inbox,
        realtime: (uid, ev) => app.realtime.notifyUser(uid, ev),
        badges: badgeService,
        push,
        jobs: app.jobs,
      }),
    weeklyGoalXp: config.LEAGUE_WEEKLY_GOAL_XP,
    publicUrl: (key) => (app.storage ? app.storage.publicUrl(key) : null),
    log: app.log,
  });
  registerLeagueRoutes(app, progression.leagues);
  registerBadgeRoutes(app, progression.badges);
  // Game ranks and seasons have ended; their routes answer older phone builds with empty shapes.
  registerRankRoutes(app);
  return progression;
}

/** Lessons, practice, the daily rewards, streaks, quests and garden, the learning games, leaderboards and the dictionary. */
export function registerLearning(
  app: FastifyInstance,
  config: AppConfig,
  options: BuildAppOptions,
  deps: Progression & {
    wallet: WalletService;
    earn: EarnService;
    gardens: GardenService;
    publicUrl: (key: string) => string | null;
    push: PushService;
    inbox: InboxService;
    friends: FriendService;
  },
): { playEvents: PlayEvents } {
  const { wallet, xp, badges, publicUrl } = deps;
  // learning together: friends' and family's circles with a shared weekly goal that lessons and practice move, and
  // cheers for each other's milestones; a block parts two people in every circle they share
  const together = new TogetherService(app.db, wallet, publicUrl, progressNotices({ inbox: deps.inbox, push: deps.push, jobs: app.jobs }));
  registerTogetherRoutes(app, together);
  deps.friends.onBlocked((blocker, blocked) => together.onBlock(blocker, blocked));
  deps.friends.onUnfriended((user, other) => together.onUnfriend(user, other));
  registerLessonRoutes(app, deps.earn, xp, badges, together);
  registerDailyGoalRoutes(app);
  // the road the learner built and named on their first screens
  registerRoadRoutes(app);
  registerDailyRewardRoutes(app, new DailyRewardService(app.db, wallet, publicUrl));
  // a Hevalo+ member's monthly box: Zêr, free gifts and that month's members-only item
  registerMembersBoxRoutes(app);
  // a streak that ended, won back by a day's learning (or a Hevalo+ member's free restore of the month); the one note
  // about Hevalo+ after a first week-long streak waits until it is sold
  registerStreakRoutes(app, new StreakService(app.db, wallet), { offerPlus: PLUS_ON_SALE && !purchasesOff(config) });
  // today's three quests, moved by finished lessons and practice, each paying a chest of gems, and Zêr to a member
  registerDailyQuestRoutes(app, new DailyQuestService(app.db, wallet));
  // the potions that fill a lesson's hearts again, found in quest chests and never sold
  registerPotionRoutes(app, wallet);
  // the learner's garden: watered from its well, grown and picked for gems, which buy more for it, and friends' visits
  const gardenNews = progressNotices({ inbox: deps.inbox, push: deps.push, jobs: app.jobs });
  registerGardenRoutes(app, deps.gardens, new GardenVisits(app.db, wallet, gardenNews));
  registerReviewRoutes(app);
  registerPracticeRoutes(app, xp, badges, together);
  // The learning games (Build a Sentence and after): approved content only, rounds made and checked here, paid by
  // performance, and their content's review in the admin panel.
  registerLearnGameRoutes(app, { xp, milestones: badges, config, recordingFiles: options.recordingFiles });
  registerWordleRoutes(app, { milestones: badges });
  // `play_changed` after every lobby change (play/events.ts), so clients need not poll; the gateway is looked up when
  // needed, since it is set up further down.
  const playEvents = new PlayEvents(
    app.db,
    {
      notifyUser: (uid, ev) => app.realtime.notifyUser(uid, ev as never),
      publish: (room, ev) => app.realtime.publish(room, ev as never),
    },
    { log: app.log },
  );
  // a finished Peyvok Battle, Rhyme Match or story game moves its players' badges
  playEvents.onFinished(
    (game, lobbyId) => void badges.onGameFinished(game, lobbyId).catch((err) => app.log.warn({ err }, 'game badges failed')),
  );
  // Peyvok Battle: server-authoritative and safe to poll.
  registerWordleBattleRoutes(app, { xp, onChange: (id, o) => playEvents.changed('wordle-battle', id, o) });
  registerRhymeRoutes(app, { milestones: badges });
  // typing race (solo time trial) over admin-curated texts
  registerRaceRoutes(app, { milestones: badges });
  // Rhyme 1v1 and free-for-all: server-authoritative and safe to poll.
  registerRhymeMatchRoutes(app, { xp, onChange: (id, o) => playEvents.changed('rhyme-match', id, o) });

  // Leaderboards: Redis sorted sets rebuilt from Postgres when read and a few minutes old, not on a timer.
  registerLeaderboardRoutes(app, new LeaderboardService(app.db, app.redis, { publicUrl }));

  registerMediaRoutes(app, config);
  // Cost-safe through-server voice-note upload.
  registerVoiceRoutes(app, config);
  registerPlacementRoutes(app);
  registerCourseMapRoutes(app);
  // jumping ahead on the path: a short test that opens a later unit
  registerPathJumpRoutes(app);
  // a word saved to the list moves the Gencîne badge
  registerDictionaryRoutes(app, badges);
  return { playEvents };
}

/**
 * The admin console's roles and two-step sign-in, and the content staff make for learners: game content, dictionary
 * imports, recordings and who says them, stories, lessons; with the starter content seeded once the server is up,
 * except under test, where seeding has its own tests.
 */
export function registerCourseContent(app: FastifyInstance, config: AppConfig, options: BuildAppOptions, adminTotp: AdminTotpService): void {
  registerAdminRoutes(app, adminTotp);
  registerGameContentRoutes(app);
  // starting a dictionary import from the panel, so it needs no shell on the host
  registerDictionaryImportRoutes(app, options.ferheng);
  // recordings for the alphabet page, made in the admin panel
  registerAlphabetAudioRoutes(app, config);
  // And the Kurdish lessons use, delivered with their exercises; a take may complete a Kurmanji Road chapter, which then
  // goes online by itself (content/road-chapters.ts), except under test, where no road is seeded.
  const roadChapters = new RoadChapterWatch(app.db, app.log, undefined, undefined, () => bustGames(app.cache));
  registerLessonAudioRoutes(app, config, config.NODE_ENV === 'test' ? undefined : () => void roadChapters.nudge());
  // Hevalo's and Xezo's recorded reactions, which the apps play at moments anywhere.
  registerReactionRoutes(app);
  // And who says each of those recordings, set or changed after recording.
  registerRecordingVoiceRoutes(app, config, options.recordingFiles);
  // And everything each voice says, for the "Record by person" page; Road lessons only in files are listed too, except
  // under test, where nothing is seeded.
  registerRecordingRoutes(app, { withRoadFiles: config.NODE_ENV !== 'test' });
  // Stories: reading for everyone, writing in the admin panel, and the starter stories seeded once each, published and
  // kept as their files say until changed in the panel.
  registerStoryRoutes(app, new StoriesService(app.db, app.cache));
  // and the road certificate: earned from the learner's own records, checked by its number on Hevalo's site
  registerBookRoutes(app);
  registerCertificateRoutes(app, { origin: config.APP_BASE_URL });
  registerStoryAdminRoutes(app, new StoryAdminService(app.db, app.cache));
  if (config.NODE_ENV !== 'test') {
    app.addHook('onReady', async () => {
      await seedStarterStories(app.db, app.log, undefined, app.cache);
    });
  }
  // Admin content management: draft, review, publish, with optimistic locking.
  registerContentAdminRoutes(app, new ContentAdminService(app.db, app.cache));
  // And the starter lessons, seeded once each as drafts to record and publish, then the Kurmanji Road's, each once as a
  // draft in its own course (content/road-seed.ts).
  if (config.NODE_ENV !== 'test') {
    app.addHook('onReady', async () => {
      await seedStarterLessons(app.db, app.log);
      await seedRoadLessons(app.db, app.log);
      // A chapter whose lines were all recorded before its lessons arrived goes online now.
      await roadChapters.nudge();
      // And the learning games' starters: the first case, from the Road's lines once present (games/starters.ts), then each
      // game's first rows, made once from the course and published (games/starter-library.ts).
      await seedStarterGameContent(app.db, app.log);
      await seedStarterLibrary(app.db, app.log, app.cache);
      // Build a Sentence's copies of the lessons' sentences follow every later correction (games/lesson-sentences.ts).
      await refreshLessonSentences(app.db, app.log, app.cache);
      // The library's Impostor starters give way to the curated deck on this start, not only the next.
      await supersedeImpostorStarters(app.db, app.log, app.cache);
      // And the Stories' starter riddles and proverbs, published and kept as their files say until changed (lore/starters.ts).
      await seedStarterLore(app.db, app.log);
      // And Detective's cases and the Memory Thief's deck, kept as their files say until a row is changed
      // (games/detective-cases.ts, games/memory-thief-deck.ts); both read the course and stories seeded above.
      await seedDetectiveCases(app.db, app.log, app.cache);
      await seedMemoryThiefDeck(app.db, app.log, app.cache);
      // And the little texts both the Memory Thief and Build a Sentence play with (games/little-texts.ts).
      await seedLittleTexts(app.db, app.log, app.cache);
      // And the typing race's built-in texts, cut from the same stories, lessons, proverbs and riddles (game/race-texts-seed.ts).
      await seedRaceTexts(app.db, app.log);
    });
  }
}
