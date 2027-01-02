export {
  normalizeKurdish,
  foldDiacritics,
  letterCount,
  letterKey,
  dictionaryKey,
  foldLetter,
  answerKey,
  isSoraniDialect,
} from './kurdish-text.js';
/** Usernames: the one rule the server, the browser and the phone check, and how a name is read out of text. */
export * from './username.js';
export * from './username-change.js';
export * from './account-details.js';
export * from './mentions.js';
export { matchedParts, type TextPart } from './search-highlight.js';
export { POST_SEARCH_MAX, findsPosts, isShortWord, needsCare, postSearchWords } from './post-search.js';
export { plan, toLexicon, type Chunk, type ConvertedEntry, type SourceEntry } from './ferheng.js';
export { FERHENG_LANGS, publishedFerheng, type FerhengSource, type Manifest } from './ferheng-source.js';
export { escapeHtml, isPlainPath, stripControlChars, stripHiddenChars } from './sanitize.js';
export { XSS_PAYLOADS } from './xss-corpus.js';
export { COUNTRIES, countriesIn, countriesLike, countryName, type Country } from './countries.js';
export {
  invitePath,
  inviteLinkPattern,
  parseInvite,
  inviteRoutePath,
  type GameInvite,
  type GameInviteType,
} from './game-invites.js';
export * from './join-link.js';
export * from './post-links.js';
export * from './date-tag.js';
export { dateText, listText, MONTH_NAMES } from './locale-text.js';
export { megabytesText, numberFormat, numberText, type NumberOptions, type NumberWriter } from './number-text.js';
export { figureDigits, persianDigits, plusFirst, westernDigits } from './digits.js';
export {
  APP_LOCALES,
  APP_LOCALE_CODES,
  DEFAULT_LOCALE,
  isAppLocale,
  localeDir,
  localeFromTag,
  offeredLocales,
  LOCALES_IN_REVIEW,
  type AppLocale,
} from './locales.js';
/** The languages lessons explain themselves in, which one a learner gets, and how a typed meaning in each is compared. */
export {
  LESSON_LANGS,
  isLessonLang,
  lessonLangDir,
  lessonLangFromTags,
  lessonLangName,
  meaningKey,
  meaningLooseKey,
  meaningWordKey,
  resolveLessonLang,
  type LessonLang,
  offeredLessonLangs,
} from './lesson-langs.js';
/** The lesson player: what follows an answer, missed items asked again, resumed lessons, answer drafts and the key bar. */
export {
  ASKS_BY_TYPE,
  EXERCISE_ASKS,
  GAP,
  REASK_GAP,
  RUN_SHOWN_FROM,
  VERDICT_TIMING,
  AnswerQueue,
  answerMarkedInPlace,
  currentExercise,
  currentStep,
  feedbackKind,
  initPlayer,
  isReask,
  lastVerdict,
  nextRun,
  practisableMistakes,
  PRACTICE_SESSION_SIZE,
  progress,
  reduce,
  runMilestone,
  splitGap,
  type DeliveredExercise,
  type ExerciseAsk,
  type ExerciseType,
  type Feedback,
  type FeedbackKind,
  type GradeResult,
  type NewWord,
  type PendingAnswer,
  type PlayableSession,
  type PromptToken,
  type PlayerAction,
  type PlayerState,
  type PlayerStatus,
  type PutAway,
  type PutAwayType,
  type RecordedAnswer,
  type ResumeMemory,
  type SelfRating,
  type Step,
  type SubmitFn,
  type Verdict,
} from './lesson-player.js';
/** Hearts in a lesson and the potion that fills them again: what costs one, how many are left, where potions are found. */
export {
  CHEST_HOLDS_POTION,
  FREE_MISS_TYPES,
  HEART_FREE_DAYS,
  LESSON_HEARTS,
  POTION_CAP,
  POTION_GEWHER,
  costsHeart,
  heartsDue,
  heartsLeft,
  potionFills,
  type Hearts,
} from './lesson-hearts.js';
/** How hard each exercise is and how able each learner is, nudged after every first answer. */
export {
  HARD_BELOW,
  HARD_MIN_ANSWERS,
  SKILL_LIMIT,
  START_ABILITY,
  featuresOf,
  guessChance,
  isHardOne,
  observeAnswer,
  optionsOf,
  seedDifficulty,
  stepSize,
  successChance,
  type Estimate,
  type ItemFeatures,
} from './difficulty.js';
/** Due review mixed into lessons: how many, which kinds, and where they fall. */
export { LESSON_REVIEW_MAX, LESSON_REVIEW_SHARE, LESSON_REVIEW_TYPES, SAID_AGAIN_HOURS, lessonReviewCount, mixReview } from './lesson-review.js';
/** The week a kept streak is shown in, laid out the same on the phone and the website. */
export { streakWeek, weekdayName, type RecentDay, type WeekDay, type WeekDayState } from './streak-week.js';
export { addDays, firstDayOfWeek, weekStartsOn } from './week-start.js';
/** The daily view's two weeks, its stats and what its insights say, read alike by both apps. */
export {
  TODAY_DAYS,
  insightTrend,
  recentDays,
  splitWeeks,
  weekInsights,
  weekStats,
  xpAxis,
  type Insight,
  type TodayBadge,
  type TodayDay,
  type TodayWeek,
  type TodayWeeks,
  type WeekStats,
} from './daily-view.js';
/** Restoring a streak that ended: how it is won back, how long it is offered, and what a Hevalo+ member is given. */
export * from './streak-repair.js';
export * from './streak-holds.js';
export * from './stamp-ring.js';
export * from './plus.js';
export { atMembershipEnd } from './membership-end.js';
/** One round a day of each game without Hevalo+: the games, the refusal and the day's view. */
export * from './daily-play.js';
/** Zêr: what it is worth in money, and how it is earned. */
export * from './zer.js';
/** Gewher, the garden's gems: earned by everyone, never sold, spent in the garden and on potions; and the garden itself. */
export * from './gewher.js';
export * from './garden.js';
export * from './garden-pictures.js';
export * from './garden-masks.js';
export * from './garden-scene.js';
export * from './garden-tiles.js';
export * from './garden-beauty.js';
export * from './garden-goals.js';
export * from './garden-asks.js';
export * from './garden-cart.js';
export * from './garden-visitors.js';
export * from './garden-postcards.js';
export * from './garden-themes.js';
export * from './garden-week.js';
export * from './garden-visits.js';
export * from './garden-known.js';
export * from './garden-festival.js';
export * from './garden-shop.js';
export * from './garden-step.js';
export * from './garden-light.js';
export * from './garden-critters.js';
export * from './garden-wind.js';
export * from './home-today.js';
export * from './welcome-back.js';
/** Your week in Kurdish: last week's card on Home in the first days of a new one. */
export * from './week-recap.js';
/** Learning together: small circles that build something with the days they learn, and cheers for friends' milestones. */
export * from './together.js';
export * from './joint.js';
export * from './joint-board.js';
export * from './circle-works.js';
export { circleWorkSvg, workPartsAt, workPartsOf, type CircleWorkArtOptions } from './art/circle-works.js';
/** The phone checkout: which products are packs or plans, who may buy, and what a purchase gave. */
export * from './checkout.js';
export * from './earning.js';
/** Today's three quests, and the chests they pay: learning only, never anything paid. */
export {
  QUEST_KINDS,
  holdsAmount,
  justDone,
  nextChest,
  questRows,
  waitingRows,
  withOpened,
  type ChestHolds,
  type ChestOpening,
  type ChestTier,
  type Quest,
  type QuestDay,
  type QuestKind,
  type QuestRow,
  type QuestStep,
} from './quests.js';
/** Event quests: their order, whether each can be claimed, and what each pays. */
export {
  eventQuestShare,
  eventQuestState,
  eventQuestTitle,
  eventRewardParts,
  sortEventQuests,
  type ActiveEvent,
  type EventQuest,
  type EventQuestReward,
  type EventQuests,
  type EventQuestState,
  type EventQuestType,
  type EventRewardCurrency,
} from './event-quests.js';
/** The daily XP goal's targets and its status. */
export { GOAL_OPTIONS, isGoalOption, type DailyGoalStatus, type GoalOption } from './daily-goal.js';
/** A right answer's praise in the course's own Kurdish: content, kept beside the player rather than in the translations. */
export { PRAISE, praiseFor, praiseWords } from './praise.js';
/** What a lesson pays, for the server's XP rules and the "+10–20 XP" a stop's card shows. */
export { ACCURACY_BONUS_XP, BASE_LESSON_XP, PAID_STORY_REPEATS_PER_DAY, REPEAT_XP_FACTOR, lessonXpRange } from './xp.js';
/** How often a buzz may be felt, on the phone and on a touch screen alike. */
export { HAPTIC_EVENTS, PACING, createPacer, type HapticEvent, type Pacer, type PacingRules } from './haptics.js';
/** Spring motion, the rubber band past an edge, and where a flick comes to rest, for the phone's sheets and menus. */
export {
  APPLE_SPRINGS,
  DECELERATION,
  RUBBER_BAND,
  project,
  releaseVelocity,
  rubberBand,
  shouldDismiss,
  snapTarget,
  springEasing,
  springFor,
  type DragSample,
  type Spring,
  type SpringSpec,
} from './motion-physics.js';
/** The one celebration for a lesson, a level, a rank, a league or a badge, timed the same on both apps. */
export {
  BURST,
  CELEBRATE_MS,
  burstPlan,
  celebrationEndMs,
  celebrationPlan,
  type CelebrationPlan,
  type Fleck as CelebrationFleck,
} from './celebration.js';
/** What else a finished lesson did (today's goal, the streak, a new level, the league) and what its results offer next. */
export {
  NO_LESSON_MOMENTS,
  RESULTS_TIMING,
  anyLessonMoment,
  freezeLine,
  lessonMoments,
  resultsActions,
  resultsGrade,
  type FreezeLine,
  type LessonMoments,
  type LessonOutcome,
  type LessonStanding,
  type LessonStreakMark,
  type ResultsAction,
  type ResultsActions,
  type ResultsGrade,
} from './lesson-moments.js';
/** After the results: the line under the title, the sitting's time and pace, Hevalo's words on a kept streak, and the moments that follow, alike on both. */
export {
  QUICK_PACE,
  afterResults,
  resultsLine,
  resultsOutcome,
  sittingClock,
  sittingPace,
  streakMood,
  streakSpeech,
  type AfterResults,
  type ChapterDone,
  type ResultsLine,
  type ResultsOutcome,
  type StreakMood,
} from './lesson-end.js';
/** A win as it is shared: the mark its line ends on, the word game's grid, and which wins are offered for sharing. */
export * from './win-share.js';
/** A win's own address, and the picture a link to it is drawn with. */
export * from './win-link.js';
/** What a win's card says, in the sender's language. */
export * from './win-words.js';
/** Parts of speech, read from the short or long labels the word lists and the dictionary use. */
export * from './parts-of-speech.js';
export * from './tab-bar-scroll.js';
export * from './selector-lens.js';
/** The lesson path a course map is drawn as: the current skill, milestones, unit colours and stop places. */
export {
  PATH_GEOMETRY,
  PATH_MASCOT,
  PATH_RETURN,
  PATH_JUMP,
  UNIT_TONES,
  UNIT_TONE_ORDER,
  jumpMistakesAllowed,
  jumpPassed,
  jumpPlan,
  lean,
  LESSON_KINDS,
  lessonKind,
  lessonPath,
  openingStops,
  continues,
  lessonStates,
  mascotSpot,
  nextLaunch,
  pathChanges,
  pathSnapshot,
  type Finish,
  type LessonKind,
  type LessonPath,
  type LessonState,
  type PathChanges,
  type PathLesson,
  type PathMapInput,
  type PathSkill,
  type PathSkillState,
  type PathSection,
  type PathSnapshot,
  type PathStop,
  type PathUnit,
  type PathUnitInput,
  type PlacedStop,
  type ReviewStop,
  type RingAt,
  type RingChange,
  type SectionState,
  type SkillStop,
  type StopState,
  type StoryStop,
  type TrophyStop,
  type UnitTone,
  unitTone,
} from './lesson-path.js';
/** A topic's rounds: the ring round its stop and the stars under it, from how often each lesson was finished. */
export { PATH_BAR, TOPIC_STARS, applePath, barPieces, nextInRound, sealApples, topicRounds, type TopicRounds } from './lesson-rounds.js';
/** The learner's own road: which Kurdish, who it is for, how much they know, the goal they set and the name they gave it. */
export {
  ROAD_DIALECTS,
  ROAD_FOR,
  ROAD_LEVELS,
  ROAD_NAME_MAX,
  ROAD_TITLE_MAX,
  ROAD_WHEN,
  ROAD_WHEN_HOUR,
  SORANI_ROAD_OPEN,
  defaultRoadTitle,
  findsPlaceFirst,
  isRoadDialect,
  isRoadFor,
  isRoadLevel,
  isRoadWhen,
  lessonsForGoal,
  offersJump,
  parseRoadPlan,
  roadInitial,
  roadName,
  roadTitle,
  roadTitleShown,
  roadVariety,
  type RoadDialect,
  type RoadFor,
  type RoadLevel,
  type RoadPlan,
  type RoadView,
  type RoadWhen,
} from './road-plan.js';
/** "Kurdish and you": four equal answers to how somebody lives with the language, and their pictures. */
export { KURDISH_SIGNS, LEVEL_SIGN, SIGN_LEVEL, isKurdishSign, writeKurdishTo, type KurdishSign } from './kurdish-sign.js';
export { kurdishSignSvg, type KurdishSignArtOptions } from './art/kurdish-signs.js';
/** The road certificate: its stamp, number, checking address and where its words sit, and the words in each language. */
export {
  CERTIFICATE_CODE_LENGTH,
  CERTIFICATE_LINES,
  CERTIFICATE_NAME_CHANGES,
  CERTIFICATE_NAME_MAX,
  CERTIFICATE_TIERS,
  certificateCheckUrl,
  certificateCodeFrom,
  certificateName,
  certificateTier,
  formatCertificateCode,
  isCertificateTier,
  normalizeCertificateCode,
  type CertificateLine,
  type CertificateLineKey,
  type CertificateTier,
} from './certificate.js';
export {
  CERTIFICATE_TITLE,
  certificateCount,
  certificateDate,
  certificateText,
  certificateWords,
  countCategory,
  type CertificateText,
  type CertificateWords,
  type Counted,
} from './certificate-words.js';
export { qrModules, type QrLevel } from './qr.js';
/** A person's friend code: the address it holds, reading a scanned one back, and the drawing both apps make. */
export {
  FRIEND_CODE_INK,
  FRIEND_CODE_QUIET,
  friendCodeDrawing,
  friendCodeText,
  friendCodeUrl,
  friendCodeUserId,
  type FriendCodeDrawing,
  type FriendCodeMark,
} from './friend-code.js';
/** The land the lesson path runs through: each unit's landscape, its landmark and the person who belongs to it. */
export {
  PATH_GROUNDS,
  PATH_LANDMARKS,
  PATH_LANDS,
  PATH_MOTION,
  PATH_APPLE_REACH,
  PATH_PIGEON_FLIGHT,
  PATH_SCENE_MOTION,
  PATH_SCENE_REACH,
  PATH_STAMP_MOMENT,
  PATH_STAMP_SHADOW,
  PATH_STAMP_REPRESS,
  PATH_REPRESS_SHADOW,
  stampShadow,
  PATH_WAX_GOLD,
  PATH_WAX_FIRE,
  flickerAt,
  waxGlintAt,
  PATH_SCENE_ORDER,
  PATH_SCENERY,
  PATH_SCENERY_SPOT,
  PATH_START_WORDS,
  landmarkBox,
  hevaloEats,
  pathLand,
  pathScene,
  sceneBeat,
  sceneBeatMs,
  unitScenery,
  type PathBox,
  type SceneAct,
  type SceneBeat,
  type PathGround,
  type PathLand,
  type PathLandmark,
} from './path-world.js';
/** Practice as a hub: its kinds of session, what each draws on, and what the hub shows. */
export { PRACTICE_MODES, PRACTICE_MODE_TYPES, type PracticeHub, type PracticeHubUnit, type PracticeMode } from './practice.js';
export {
  KURMANJI_KEYS,
  MIN_RECORDING_BYTES,
  MIN_RECORDING_MS,
  SORANI_KEYS,
  answerDiff,
  emptyDraft,
  emptyLiveMatch,
  emptyMatch,
  encodeAnswer,
  insertAtSelection,
  isArabicScript,
  isDraftComplete,
  isLeftMatched,
  isRightMatched,
  letterDiff,
  liftTile,
  pairKey,
  placeTile,
  recordingProblem,
  tapLeft,
  tapLive,
  tapRight,
  tileAnswer,
  typedHint,
  typingKeys,
  type DiffSegment,
  type DraftAnswer,
  type LiveMatchOutcome,
  type LiveMatchState,
  type MatchPair,
  type MatchState,
  type PickedCard,
  type Selection,
  type TypedHint,
} from './lesson-answers.js';
/** How an answer is graded: one function for the server and for a downloaded lesson played offline. */
export * from './lesson-grading.js';
export { englishKey } from './english-answer.js';
/** Lessons downloaded for offline use: what a download holds, what is sent back, and the limits. */
export * from './offline.js';
/** Grammar notes ("Tips"), parsed once for the phone and the browser. */
export { parseInline, parseMarkdown, parseTip, type Block, type Span, type TipCard, type TipExample } from './grammar-markdown.js';
/** Group role rules, which every app reads to decide what to show. */
export {
  ROLES,
  MAX_GROUP_MEMBERS,
  GROUP_NAME_MIN,
  GROUP_NAME_MAX,
  GROUP_DESCRIPTION_MAX,
  canEditGroup,
  isRole,
  roleRank,
  outranks,
  canManage,
  canSetRole,
  type Role,
} from './group-roles.js';
/** Removed or banned, asking to come back, and clearing a group's chat: the rules both apps and the server read. */
export {
  GROUP_BAN_DURATIONS,
  GROUP_BAN_REASON_MAX,
  GROUP_NOTIFY_MUTES,
  GROUP_REQUEST_NOTE_MAX,
  GROUP_REQUEST_COOLDOWN_DAYS,
  banEndsAt,
  canModerateGroup,
  requestCooldownDays,
  type GroupBan,
  type GroupBanDuration,
  type GroupChatCleared,
  type GroupNotifications,
  type GroupNotifyMute,
  type GroupRejoinRequest,
  type GroupRequestState,
  type GroupStanding,
} from './group-membership.js';

/** Tags and badges: the API decides whether a claim is allowed, and both clients offer the same options. */
export {
  claimableCatalog,
  purchasableTags,
  tagLabel,
  type Acquisition,
  type ClaimedTag,
  type DisplayTag,
  type ProfileTags,
  type TagKind,
  type TagRow,
} from './tags.js';
/** The one-time notice that the shop's art was replaced; the items stay their owners' and nothing is handed back. */
export { shouldShowRefreshNotice, type RefreshedInventory } from './cosmetics.js';

/** Writing a post, words and a slideshow of pictures in one box: the limits, the post kind, character counting and the saved draft. */
export * from './post-composer.js';
export * from './post-pages.js';
export * from './post-poll.js';
export * from './post-replies.js';
export * from './post-tags.js';
export * from './chat-backgrounds.js';
export * from './post-voice.js';
/** Where a reader is in a post's slideshow, as both apps draw its dots. */
export * from './slideshow.js';
/** A few uploads at a time, the rest in turn. */
export * from './upload-queue.js';
export {
  ALPHABET_CLIPS,
  ALPHABET_CLIP_GROUPS,
  ALPHABET_CLIP_MAX_SECONDS,
  LETTER_CLIPS,
  alphabetClipWord,
  borrowedAlphabetTake,
  isAlphabetClipKey,
  sameWordClips,
  type AlphabetClip,
  type AlphabetClipGroup,
  type BorrowedTake,
} from './alphabet-audio.js';
/**
 * Words to know (colours, numbers, days and months), taught as the alphabet is: each word in both dialects with its
 * meaning, its sound, the "Check yourself" round, and numbers up to 9999 spelled out.
 */
export {
  CALENDAR_MONTHS,
  COLOURS as WORD_COLOURS,
  NEWROZ,
  RELATIVE_DAYS,
  SEASONS,
  SEASON_ORDER,
  WORD_SET_IDS,
  dayAfter,
  dayParts,
  findWord,
  glossIn,
  isWordSetId,
  kurdishWeekday,
  wordGloss,
  wordGroups,
  wordIn,
  wordSet,
  type CalendarMonth,
  type Colour as WordColour,
  type Day as WordDay,
  type DayOfYear,
  type Dialect as WordDialect,
  type Gloss as WordGloss,
  type KurdishMonth,
  type Month as WordMonth,
  type NumberWord,
  type Season,
  type SetWord,
  type Word as KurdishWord,
  type WordGroup,
  type WordGroupId,
  type WordSetId,
} from './word-sets/words.js';
export { KURDISH_NUMBER_MAX, easternDigits, kurdishNumber, readDigits } from './word-sets/number.js';
export { isOwnMeaning, repeatsWord, shortMeaning } from './word-meaning.js';
export { askWordAgain, makeWordRound, type WordQuestion, type WordQuestionKind } from './word-sets/practice.js';
export { WORD_CLIPS as SYNTHESISED_WORD_CLIPS } from './word-sets/clips.js';
export {
  SYNTHESISED_WORDS_PATH,
  WORD_SET_CLIPS,
  isWordSetClipKey,
  wordSetRecordings,
  wordSetSounds,
  type WordSetSounds,
} from './word-sets/sounds.js';
/**
 * The two Kurdish alphabets as the alphabet pages teach them: letters, sounds, example words, where each sound plays from
 * and the "Check yourself" round. Plain names from alphabet/ take a prefix here so they cannot clash.
 */
export {
  LATIN as LATIN_LETTERS,
  SORANI as SORANI_LETTERS,
  MEANINGS as ALPHABET_MEANINGS,
  bandOf,
  compareLocaleOf,
  formsOf,
  indexInWord,
  likeFor,
  missingFromReadersScript,
  soraniLikeFor,
  type Band as LetterBand,
  type CompareLocale,
  type LatinLetter,
  type Likeness as SoundLikeness,
  type Meaning as AlphabetMeaning,
  type SoraniLetter,
} from './alphabet/letters.js';
export {
  again as askAgain,
  makeRound as alphabetRound,
  type Option as AlphabetOption,
  type Question as AlphabetQuestion,
  type Script as AlphabetScript,
  type Topic as AlphabetTopic,
} from './alphabet/practice.js';
export {
  latinGroups as latinLetterGroups,
  latinHint as latinLetterHint,
  meaningLocale as exampleMeaningLocale,
  soraniGroups as soraniLetterGroups,
  type GroupId as LetterGroupId,
  type LetterGroup,
} from './alphabet/page.js';
export { CLIPS as SYNTHESISED_ALPHABET_CLIPS } from './alphabet/clips.js';
export {
  SYNTHESISED_ALPHABET_PATH,
  alphabetClipText,
  alphabetRecordings,
  alphabetSounds,
  latinSoundKey,
  latinWordKey,
  pairWordKey,
  soraniSoundKey,
  soraniWordKey,
  type AlphabetSounds,
} from './alphabet/sounds.js';
/** Which Kurdish texts a lesson wants recorded and the key a recording is filed under, shared by the audio studio and the API. */
export {
  LESSON_AUDIO_MAX_SECONDS,
  LESSON_AUDIO_TEXT_MAX,
  lessonAudioKey,
  lessonAudioTargets,
  primaryAudioTarget,
  shownInPrompt,
} from './lesson-audio.js';
/** Conversations in lessons: their shape, limits, and the keys each part's recordings are filed under. */
export * from './conversation.js';
/** Hevalo's and Xezo's reaction lines: the catalogue, the key each take is filed under, and which plays when. */
export * from './reactions.js';

/** Age from a birth month and year: the API decides who is a minor, and both sign-up forms ask and refuse alike. */
export {
  ADULT_AGE,
  AGE_STOP_DAYS,
  DIGITAL_CONSENT_AGE,
  EARLIEST_BIRTH_YEAR,
  MIN_CHILD_PROFILE_AGE,
  MIN_SIGNUP_AGE,
  ageInYears,
  birthYearChoices,
  isBelowConsentAge,
  isBelowMinimumAge,
  isMinor,
  isPlausibleBirthMonth,
  type BirthMonth,
} from './age.js';

/** Letters by bird: pen pals writing in Kurdish, within an age band, carried by each writer's bird. */
export {
  BIRD_CALLS_PER_DAY,
  BIRD_OUT_DAYS,
  LANDINGS_MAX,
  LETTERS_CHANGED,
  LETTERS_PAGE,
  LETTERS_PAGE_MAX,
  LETTERS_PER_DAY,
  LETTER_AGE_BANDS,
  LETTER_BIRDS,
  LETTER_BIRDS_FOR_ALL,
  LETTER_BIRD_GOLD,
  LETTER_BIRD_GOLD_SINCE,
  LETTER_BIRD_ORDER,
  LETTER_BIRD_GEWHER,
  LETTER_BIRD_PRICE,
  LETTER_MAX,
  LETTER_MIN,
  PEN_PALS_MAX,
  SKY_BIRDS_SHOWN,
  VISIT_HOURS,
  contactDetails,
  freshLetters,
  isLetterBird,
  isMembersBird,
  letterAgeBand,
  letterBirdOf,
  letterBirdPrice,
  letterNoticeOf,
  letterProblem,
  letterText,
  letterThreadPath,
  withEarlierLetters,
  type BirdOutResult,
  type ContactDetail,
  type LetterAgeBand,
  type LetterBirdChoice,
  type LetterFlight,
  type LetterItem,
  type LetterLanding,
  type LetterNotice,
  type LetterPerson,
  type LetterProblem,
  type LetterReturnReason,
  type LetterThread,
  type LetterVisitor,
  type LettersChangedEvent,
  type LettersHome,
  type LettersRefusal,
  type PenPal,
  type VisitorAnswer,
} from './letters.js';
/** A letter's own paper, the drawing and notes on it, the colours it is drawn in, and the letter widget's shapes. */
export * from './letter-paper.js';
export * from './ink.js';
export * from './bucket.js';
export * from './neat-shapes.js';
export * from './drawn-again.js';
export * from './stickers.js';
export * from './own-stickers.js';
export * from './writing-fonts.js';
/** The letters window, worked out once for both apps: which bird is where on the sill, and what is said under it. */
export {
  emptyLook,
  firstLook,
  flightOf,
  landingsOf,
  lookAfterAnswer,
  lookAfterBirdChosen,
  lookAfterCall,
  lookAfterLanded,
  lookAfterOwnGone,
  lookAfterRecall,
  lookAfterSend,
  lookAfterSendOn,
  lookAfterVisitorGone,
  lookInMotion,
  lookWithMoment,
  nextLook,
  untilServerTime,
  type LetterWindowScene,
  type WindowLanded,
  type WindowLook,
  type WindowMoment,
  type WindowReturn,
  type WindowSpot,
} from './letter-window.js';

/** Stories and their quizzes: presets, word bands, paragraph and sentence splitting, and the API shapes. */
export * from './stories.js';
/** What a story must be before it is saved or published, one copy for the API, the importer and the editor. */
export * from './story-authoring.js';
/** The covers a story can have (the shop's backgrounds, keyed as `stories.cover` stores them) and the kilim used without one. */
export * from './story-covers.js';
export { smallArt } from './small-art.js';
/** The riddles and proverbs: lists and translations, what solves a riddle, the day's riddle and proverb, and the API shapes. */
export * from './lore.js';
export * from './lore-translations.js';

/** Inviting friends to online games and playing again (play), gifts in the chat (gifts) and the chat messages that carry them (chat-cards). */
export * from './play.js';
export * from './gifts.js';
/** The gifts themselves, their meanings, and the gift bag; the safeguards on spending Zêr on them. */
export * from './gift-catalogue.js';
/** The moment a gift is opened (and the sender's, as it goes): its glow, rays and timing. */
export * from './gift-moment.js';
export * from './gift-safety.js';
/** The gift vault: who may sell gifts back to Hevalo, for what, how much a month, and the shapes of its answers. */
export * from './vault.js';

/** The learning games: the registry, the two varieties as 'kmr' | 'ckb' with their script rules, content schemas and round shapes. */
export * from './games/index.js';

/** Shop items by kind: the categories, search, filters and orders the shop, the inventory and the gift picker share. */
export * from './shop-items.js';
export * from './shop-sections.js';
export * from './shop-descriptions.js';
/** The price ladder and the rarity each step is shown as, word tags worn by the name, and bundles sold for less than their parts. */
export * from './shop-prices.js';
export * from './shop-tags.js';
export * from './shop-bundles.js';
export * from './chat-cards.js';
export * from './chat-voice.js';
/** Reactions on chat messages: the six emoji, one each, and how a message's chips are counted and kept current. */
export * from './chat-reactions.js';
/** Roj, what someone shares of their day with friends: its limits, and what may lie over a picture. */
export * from './roj.js';
export * from './roj-faces.js';
export * from './roj-video.js';
export * from './post-reactions.js';
export * from './first-post.js';
export * from './no-proof.js';
export { APPLE_VIEW, BOUGH_LEAVES, BOUGH_ROOT, BOUGH_TWIG, BOUGH_VIEW, CRUMB_VIEW, LEAF_VIEW, TWIG_VIEW, appleTwig, boughWood, crumb, foldedLeaf, launchApple, type CrumbKind, type LeafPlace, type LeafTone } from './art/launch-bough.js';
export { ROJ_GROUND_COLOUR, ROJ_GROUND_INK, rojGroundSvg } from './art/roj-grounds.js';
/** Home as pages, one to a screen, how a post's words are set and the paper they are written on. */
export * from './follow.js';
export * from './home-feed.js';
export * from './road-book.js';
export * from './post-page.js';
export * from './post-paper.js';
export { paperGrain } from './art/paper-specks.js';
export { PAGE_STRIP, paperPageEnds, paperPagePieces, paperPrint, paperPrintRoom, paperSheetRoom, type PagePiece, type PaperPageOptions } from './art/paper-page.js';
export { ROJ_CARD_GARDEN, ROJ_CARD_SKY, ROJ_CARD_WORDS, rojCardInk, rojCardSvg } from './art/roj-cards.js';
/** Unread chat counts for the badges, a group's capped, and how a badge writes one. */
export * from './chat-unread.js';
/** The Kurdish openers an empty chat offers, and which variety it offers them in. */
export * from './chat-greetings.js';
/** Where each message sits in a chat thread (days, runs, the times shown), and which messages are only emoji. */
export * from './chat-thread.js';

/** Typing Kurdish (the race, Peyvok's keyboard, the keyboard guide): how typed text is read and scored, and the race's shapes. */
export * from './typing.js';
/** The typing race's built-in texts, drawn from the stories, lessons, proverbs and riddles. */
export * from './race-texts.js';

/** The one-time rating box, "Send feedback", the store prompt (never tied to the stars) and the admin's feedback inbox. */
export * from './feedback.js';

/** Crash reports from the apps: what one may carry, the limits, and how its text is cleaned of anything that could name somebody. */
export * from './client-errors.js';

/** Hevalo the deer holding up a board, for the rating box and the keyboard guide on both apps. */
export * from './deer.js';

/** Reports, moderation cases, sanctions and appeals. */
export * from './reports.js';
/** How a shared picture is checked before others see it: held, refused with a reason, or asked about again. */
export * from './picture-review.js';
/** Accounts held while a person checks a possible return of a banned person, and what a ban does to content. */
export * from './account-hold.js';
/** Copyright notices from the public form, counter-notices and strikes. */
export * from './copyright.js';
/** Game Ranks: the ranked games, the tier table, seasons and rewards, Rated or Friendly, and the API shapes. */
export * from './ranks.js';
/** Who provides Hevalo and how to reach them. */
export { PROVIDER, isProviderPlaceholder, type ProviderIdentity } from './provider.js';
// The date both legal pages show and every account agrees to.
export { POLICY_VERSION } from './legal.js';

/** Learning Leagues (the weekly table that rewards effort) and badges. */
export * from './leagues.js';
export * from './badges.js';
/** What a profile owns and was given besides its badges. */
export * from './collection.js';

/**
 * Badge medallions, rank and league emblems and season frames as SVG strings: inlined on the web, `SvgXml` on the phone.
 * The art's own key lists carry an `Art` prefix so they cannot clash with the catalogues' lists, which own the names.
 */
export {
  badgeSvg,
  badgeShineSvg,
  badgeShines,
  badgeColour,
  dayMedalSvg,
  streakMedalSvg,
  PODIUM_CROWN_BOX,
  PODIUM_LAUREL_BOX,
  podiumCrownSvg,
  podiumLaurelSvg,
  type DayMedal,
  type MedalOptions,
  rankEmblemSvg,
  placementEmblemSvg,
  leagueEmblemSvg,
  seasonFrameSvg,
  seasonFrameShineSvg,
  SEASON_FRAME_INNER,
  SEASON_FRAME_SHINE,
  SMALL_BADGE,
  SMALL_EMBLEM,
  SMALL_LEAGUE,
  SMALL_FRAME,
  coinSvg,
  gemSvg,
  plusSealSvg,
  CURRENCY_CANVAS,
  type CurrencyOptions,
  wordSetSvg,
  IMPOSTOR_CATEGORY_PICTURES,
  IMPOSTOR_EMBLEMS_DRAWN,
  IMPOSTOR_WAYS_DRAWN,
  impostorCategoriesInOrder,
  impostorCategoryRank,
  impostorCategorySvg,
  impostorCategoryTone,
  impostorEmblemSvg,
  impostorWaySvg,
  impostorWayTone,
  type ImpostorArtOptions,
  type ImpostorEmblem,
  type ImpostorWay,
  type WordSetArtOptions,
  type WordsCardId,
  TICKET_ART_BOX,
  TICKET_ART_OUTLINE,
  TICKET_ART_PERFORATION,
  TICKET_ART_STUB,
  TICKET_ART_TEAR,
  TICKET_ART_TILES,
  PODIUM_ART_BLOCKS,
  PODIUM_ART_NUMERAL,
  PODIUM_ART_NUMERALS,
  PODIUM_ART_RADIUS,
  PODIUM_ART_STAR,
  podiumBlockPath,
  STAMP_GLOW,
  STAMP_GLOW_REACH,
  STAMP_MEANING_INK,
  STAMP_NIGHT_GLOW,
  STAMP_NIGHT_REACH,
  STAMP_SHAPE,
  STAMP_SHELF_GLOW,
  stampBox,
  stampGlow,
  stampLook,
  stampOutline,
  stampPerforations,
  stampShapeFor,
  stampSize,
  stampSvg,
  type StampLook,
  type StampOptions,
  type StampShape,
  CAN_DO_CANVAS,
  CAN_DO_GROUND,
  CAN_DO_GROUND_HUE,
  CAN_DO_INK,
  CAN_DO_PAPER,
  CAN_DO_TOP,
  CAN_DO_TOYS,
  canDoArt,
  canDoStampLayout,
  canDoStampSvg,
  type CanDoArtOptions,
  type CanDoLayers,
  type CanDoStampLayout,
  type CanDoStampOptions,
  type CanDoToy,
  SHARE_CARD,
  SHARE_CARD_KINDS,
  isShareCardKind,
  shareCardSvg,
  CERTIFICATE_INK,
  CERTIFICATE_QR,
  CERTIFICATE_SCENE,
  CERTIFICATE_SEAL,
  CERTIFICATE_SEAL_ALONE,
  CERTIFICATE_SHEET,
  certificateSealSvg,
  certificateSvg,
  type CertificateArtOptions,
  ROAD_SEAL_FIELD,
  roadSealInk,
  roadSealSvg,
  type RoadSealOptions,
  type ShareCardKind,
  type ShareCardOptions,
  CHEST_BOX,
  CHEST_FOOT,
  CHEST_HOP,
  CHEST_GLINT,
  CHEST_HOP_BLOOM,
  CHEST_HOP_BLOOM_SIZE,
  CHEST_HOP_LAND,
  CHEST_HOP_LID,
  CHEST_HOP_LIGHT,
  CHEST_HOP_MS,
  CHEST_HOP_RAYS,
  CHEST_HOP_RAYS_REACH,
  CHEST_HOP_SHADOW,
  CHEST_HOP_SEAM,
  CHEST_HOP_COINS,
  CHEST_KNOCK,
  CHEST_KNOCK_LIFT,
  CHEST_KNOCK_MS,
  CHEST_LAYERS,
  CHEST_LID_AJAR,
  CHEST_LID_AWAY,
  CHEST_LID_RISE,
  CHEST_MOTES,
  CHEST_MOTE_MS,
  CHEST_OPEN_TOP,
  CHEST_SMALL,
  CHEST_TINTS,
  CHEST_TINY,
  CHEST_VIEW,
  chestDrawing,
  chestGlint,
  chestHopAt,
  chestKnockPose,
  chestLidAway,
  chestLidPose,
  chestLidRise,
  chestLayerSvg,
  chestMote,
  chestSvg,
  type ChestBox,
  type ChestDrawing,
  type ChestHopCurve,
  type ChestHopFrame,
  type ChestKnockFrame,
  type ChestLayer,
  type ChestLayerId,
  type ChestMote,
  type ChestPartId,
  type ChestOptions,
  type ChestPose,
  type ChestSvgOptions,
  HEART_ART_VIEW,
  HEART_COLOURS,
  LESSON_HEART_PARTS,
  LESSON_HEART_SMALL,
  LESSON_HEART_TINY,
  POTION_PARTS,
  POTION_SMALL,
  POTION_TINY,
  heartArtLayerSvg,
  lessonHeartDrawing,
  lessonHeartSvg,
  potionDrawing,
  potionSvg,
  type HeartArtBox,
  type HeartArtLayer,
  type LessonHeartDrawing,
  type LessonHeartOptions,
  type LessonHeartPart,
  type LessonHeartState,
  type LessonHeartSvgOptions,
  type PotionDrawing,
  type PotionOptions,
  type PotionPart,
  type PotionSvgOptions,
  PATH_LANDMARK_LOOP,
  PATH_CHEST_PAINTED,
  PATH_MILESTONE_PAINTED,
  PATH_STOP_ART,
  PATH_STOP_PAINTED,
  PATH_STOP_LOOKS,
  PATH_REST,
  PATH_STOP_TONES,
  PATH_GOLD,
  PATH_MILESTONE_ART,
  PATH_CHEST_PARTS,
  PATH_CHEST_HINGE,
  pathChestSvg,
  pathCoinSvg,
  pathMilestoneSvg,
  pathKilimSvg,
  pathWaxSvg,
  pathWaxColours,
  pathSealFireSvg,
  PATH_SEAL_FLAME,
  PATH_SEAL,
  PATH_WAX,
  PATH_STAMP_TOOL,
  type PathWaxOptions,
  type PathWaxColours,
  tilePath,
  type PathChestOptions,
  type PathChestPart,
  type PathMilestoneOptions,
  CHAPTER_ART,
  CHAPTER_ART_IDS,
  CHAPTER_ART_LOOP,
  CHAPTER_LOOP_KINDS,
  chapterArtOf,
  chapterArtSvg,
  chapterLoopBox,
  type ChapterArtId,
  type ChapterArtOptions,
  type ChapterLoop,
  type ChapterLoopKind,
  PATH_SCENE_IDS,
  PATH_SCENE_BOX,
  PATH_SCENES,
  PATH_SCENE_SPRITES,
  PATH_SCENE_SPRITE_BOX,
  PATH_SLATE_LETTERS,
  PATH_APPLE_AT,
  PATH_TEA_AT,
  pathScenePropSvg,
  pathSceneStill,
  pathSceneSpriteSvg,
  type PathSceneId,
  type PathSceneSprite,
  type SceneBox,
  type SceneLayout,
  type PathKilimOptions,
  type UnitColours,
  pathLandmarkSvg,
  pathLoopSvg,
  pathSignpostSvg,
  pathStopSvg,
  type PathSignpostOptions,
  type PathLandmarkOptions,
  type PathLoop,
  type PathLoopKind,
  type PathLoopOptions,
  type PathStopLook,
  type PathStopOptions,
  BADGES as ART_BADGES,
  BADGE_KEYS as ART_BADGE_KEYS,
  BADGE_FAMILIES as ART_BADGE_FAMILIES,
  RANK_BADGE as ART_RANK_BADGE,
  isBadgeKey as hasBadgeArt,
  SEASONS as ART_SEASONS,
  type BadgeOptions,
  type BadgeShineOptions,
  type BadgeState,
  type RankEmblemOptions,
  type PlacementEmblemOptions,
  type LeagueEmblemOptions,
  type SeasonFrameOptions,
  type SeasonFrameShineOptions,
  type BadgeKey as ArtBadgeKey,
  type BadgeFamily as ArtBadgeFamily,
  type BadgeTier as ArtBadgeTier,
  type RankTier as ArtRankTier,
  type RankDivision as ArtRankDivision,
  type LeagueTier as ArtLeagueTier,
  GAME_EMBLEMS,
  GAME_EMBLEM_SAMPLES,
  gameEmblemLayers,
  gameEmblemLoopMs,
  gameEmblemSvg,
  gameEmblemHue,
  GAME_EMBLEM_OPEN,
  gameEmblemGround,
  gameGroundTones,
  RHYME_BIRD,
  RHYME_BOUGH,
  RHYME_ENDING,
  rhymeBirdSvg,
  rhymeBoughSvg,
  gameEmblemTone,
  EXERCISE_COVERS,
  hasCover,
  isGameEmblem,
  PLAY_GAME_EMBLEM,
  playGameHue,
  type GameArtOptions,
  type GameGroundTones,
  type CoverName,
  type GameEmblem,
  type GameEmblemLayer,
  type GamePose,
  TREE_FOOT,
  TREE_TOP,
  TREE_WATER_LANDS,
  hasTreeArt,
  treeColour,
  treeRig,
  treeSeasonAir,
  treeSvg,
  waterDropSvg,
  wateringCanSvg,
  type TreeOptions,
  type TreeRig,
  type TreeSeasonAir,
  TREE_DRINK,
  TREE_GROW,
  TREE_PLANT_DROP,
  TREE_REVIVE,
  TREE_RUSTLE,
  TREE_RUSTLE_WAVE,
  TREE_SHAKE,
  TREE_SWAY,
  TREE_SWING,
  TREE_WAVE,
  TREE_WAVE_AT,
  treeGrowFrom,
  treeHeft,
  treePhase,
  treeSwayDeg,
  treeWave,
  TREE_SKIES,
  treeAir,
  treeCloudSvg,
  treeSceneSvg,
  treeSkyAt,
  TREE_STUDIO,
  TREE_STUDIO_HORIZON,
  TREE_STUDIO_PLACE,
  treeStudioSvg,
  type TreeStudioOptions,
  type TreeAir,
  type TreeSceneOptions,
  type TreeSky,
  TODAY_SCENE_LIFE,
  todaySceneSvg,
  type TodaySceneLayer,
  type TodaySceneOptions,
  LETTER_BIRD_FEET,
  LETTER_FAR_OFF,
  LETTER_FLIGHT,
  LETTER_NOTES,
  LETTER_OPENING,
  LETTER_PLANT_SWAY,
  LETTER_PLAY,
  LETTER_PLAY_BESIDE,
  LETTER_SILL,
  LETTER_SILL_SPOTS,
  LETTER_VIEW,
  LETTER_VIEW_FAR,
  LETTER_VIEW_FLIGHT,
  LETTER_VIEW_LEAVE,
  LETTER_VIEW_NOTES,
  LETTER_VIEW_SEND,
  LETTER_VIEW_SKY,
  LETTER_VIEW_SPOTS,
  letterViewBox,
  letterViewDrifts,
  letterViewFlight,
  letterViewShift,
  type LetterViewKey,
  LETTER_SKY,
  LETTER_SPRITES,
  LETTER_WINDOW_DEPTH,
  LETTER_WINDOW_PARTS,
  letterBirdSvg,
  letterDrifts,
  letterEnvelopeSvg,
  letterFlightFrom,
  letterFlightShadow,
  letterPlayShadow,
  letterPlayShows,
  LETTER_BIRD_PAINTED,
  letterShadowSvg,
  letterSillBox,
  letterSillShift,
  letterSpriteSvg,
  letterWindowSvg,
  type LetterBirdOptions,
  type LetterDrift,
  type LetterEnvelopeOptions,
  type LetterPlay,
  type LetterPlayMove,
  type LetterShadowKey,
  type LetterShadowOptions,
  type LetterSkyBird,
  type LetterSpot,
  type LetterSprite,
  type LetterSpriteOptions,
  type LetterWindowOptions,
  type LetterWindowPart,
  drawnStickerSvg, letterEdgeSvg, letterPaperSvg, GRAIN_SIDE, TOOL_PICTURE, drawToolSvg, type ToolPicture, grainCover, grainHref, grainId, grainTile,
  type LetterPaperOptions,
  PIGEON_FLIGHT,
  PIGEON_POSES,
  type PigeonPose,
  type SongbirdPose,
  WORD_PICTURES,
  WORD_PICTURE_IDS,
  wordPictureName,
  wordPictureSvg,
  detectiveStrangerSvg,
  detectiveSuspectSvg,
  type StrangerArtOptions,
  type SuspectArtOptions,
  DICTIONARY_CANVAS,
  DICTIONARY_TILE,
  dictionarySvg,
  dictionaryStillSvg,
  dictionaryTileSvg,
  dictionaryTiles,
  type DictionaryArtOptions,
  type DictionaryTile,
  GIFT_ART_IDS,
  PLUS_GIFT_ART,
  giftArtKey,
  giftArtSvg,
  giftLoopParts,
  type GiftLoopParts,
  isGiftArtId,
  type GiftArtId,
  type GiftArtOptions,
  type WordPictureId,
  type WordPictureOptions,
} from './art/index.js';
/** The art's metals, for what a screen draws around an emblem (a progress bar, a glow, confetti), so the colours match exactly. */
export {
  RANK_METAL as ART_RANK_METAL,
  LEAGUE_METAL as ART_LEAGUE_METAL,
  TIER_METAL as ART_TIER_METAL,
  type Metal as ArtMetal,
} from './art/palette.js';
/** The slate page, the one accent, right and wrong, the reward gold and Hevalo+'s own button, for both apps. */
export * from './themes.js';
/** The lesson's tips mark: a lit glass bulb in three layers, its glow, the glass and the light, beside the hearts. */
export * from './art/tips-bulb.js';
/** The Hevalo+ page's picture: the sky, and the deer with his crown, as two layers. */
export { PLUS_HERO_VIEW, plusHeroFigure, plusHeroSky } from './art/plus-hero.js';
/** A hand holding a phone, for the front page's word about the phone apps: the hand, sleeve and phone, and the finger pads over its edge. */
export { HAND_PHONE_SCREEN, HAND_PHONE_VIEW, handPhoneSvg, type HandPhoneOptions } from './art/hand-phone.js';
/** A hand holding up a game's stamp and turning it over, for the front page's games moment: its layers and the turn's frames. */
export { HAND_STAMP_CARD, HAND_STAMP_FLIP, HAND_STAMP_VIEW, handStampCardAt, handStampFlip, handStampBonesAt, handStampPointsAt, handStampShapesAt, handStampSvg, type HandStampOptions } from './art/hand-stamp.js';
/** Stories as books: the display shelves of the library and the colour of their cloth. */
export {
  DISPLAY_ASPECT,
  DISPLAY_PLINTH,
  bookCloth,
  displayAt,
  displayFront,
  displayPlace,
  displaySettle,
  displaySize,
  type DisplayPlace,
  type DisplaySize,
} from './art/book.js';
export {
  SHELF_MOST,
  isFinished,
  isUnread,
  levelShelves,
  libraryShelves,
  type LevelShelf,
  type LibraryLayout,
  type LibraryShelf,
  type LibraryShelfKey,
} from './story-shelves.js';
/** The nine hues drawings are coloured in, each in the same four steps, light and dark. */
export { HUES, HUE_NAMES, hueSteps, isHueName, type HueName, type HueScheme, type HueSteps } from './hues.js';
/** The streak's fire: its flames, sparks and logs, their colours and how each part moves, drawn the same by both apps. */
export * from './art/fire.js';
/** Hevalo's mark, the owner's deer looking back, and its loop as the apps' loader: he flows into a spinner and back. */
export {
  DEER_BREATH_LOW,
  DEER_BREATH_MS,
  DEER_LOOP_MS,
  DEER_LOOP_TURNS,
  DEER_MARK_FULL_FROM,
  DEER_MARK_VIEW,
  deerBreathAt,
  deerEyesOpen,
  deerFormKey,
  deerFormOutline,
  deerFormPath,
  deerLoopAt,
  deerLoopTrack,
  deerMarkPath,
  deerMarkTracedPath,
  type DeerLoopPose,
} from './art/deer-mark.js';
/** The deer-and-handle mark on a poster's own picture, laid out once for the server and the photo editor. */
/** A drawing bent through a map of the plane, as his head turned in the round is drawn. */
export { mapMarkup, mapPath, type PlaneMap } from './art/warp.js';
/** The wrapped gift box, and how it waits, opens and gives way, drawn and played the same by both apps. */
export * from './art/gift-box.js';
export * from './art/gift-box-motion.js';
/** How each gift's picture lives: its round of layered parts and where the apps find their pictures. */
export * from './art/gift-loop.js';
export * from './art/gift-loops.js';
export * from './art/empty-scenes.js';
export * from './art/royal-loop.js';
/** Hevalo+ given as a gift: its pictures, its gold unwrap, the sender's moment for every gift, and the giver's seal. */
export * from './art/plus-gift.js';
export * from './art/plus-unwrap.js';
export { CLOUD_BANK, PLUS_SKY, cloudBankSvg, type CloudBank } from './art/plus-sky.js';
export * from './art/gift-send.js';
export * from './art/giver-seal.js';
export * from './gift-wall.js';
/** Xezîne, the gift vault's door: locked, latched or open, its opening, and the coins' moment once a gift is sold. */
export * from './art/vault-door.js';
/** The ways into a post, drawn for the phone's chooser: a little camera, a fan of instant prints and a typewriter. */
export { POST_WAYS, postWaySvg, type PostWay, type PostWayArtOptions } from './art/post-ways.js';
/** How big the fire burns: its stages from cold logs to the Newroz fire, by the streak's days or a run of right answers. */
export {
  COLD_FIRE,
  FIRE_GROW,
  FIRE_STAGES,
  FIRE_STAGE_DAYS,
  fireGrewToday,
  fireLevel,
  fireStageIndex,
  nextFireStage,
  runFireLevel,
  type FireLevel,
  type FireStage,
} from './fire-stages.js';
/** The learner's tree: its kinds and prices, how it grows with water and fares without it, planting and watering. */
export * from './tree.js';
/** The kept streak's card: when its medal moves and when each part of the card arrives, alike on both apps. */
export { STREAK_LEAVE_MS, STREAK_LEAVE_POSE, smoothPoses, streakReveal, type MedalPose, type StreakReveal } from './streak-reveal.js';
/** The fire as a moment of its own: the day it grew, a run's milestone, and the stages a streak climbs. */
export {
  FIRE_GREW_READ_MS,
  FLAME_IGNITE,
  RUN_MOMENT_MS,
  fireLadder,
  flameMoment,
  runMoment,
  type FireLadderPlace,
  type FireLadderStep,
  type FlameMoment,
  type LitFireStage,
} from './fire-moments.js';
/** The mouth shapes a speaking character shows, and the timeline a recording's mouth follows. */
export * from './lipsync/index.js';
/** Hevalo, Hamo and Xezo: the characters who say a recording, drawn once for web and phone. */
export * from './characters/index.js';
/** The road's names as Arabic and Soranî write them, for labels in the reader's language. */
export * from './names-in-script.js';
/** "Chrome on Windows": the name a signed-in browser is listed under. */
export { DEVICE_NAME_MAX, deviceNameFrom } from './device-name.js';
/** How the wall can be ordered — newest, oldest, most popular, most discussed — and how far back a ranked wall looks. */
export * from './feed-sort.js';
/** How much of each thing one person may have (groups, friends, requests, blocks, saved words, invites, games) and the one refusal shape. */
export * from './limits.js';
// The security log's kinds of event, how serious each is and how the panel names it.
export * from './security-log.js';
// The admin roles, what each may do, and who counts as staff: the API's guards and the console's nav read the same lists.
export * from './admin-roles.js';
export * from './staff-notes.js';
export * from './staff-permissions.js';
// Every picture an admin can replace with an upload, and how the apps find the replacement.
export * from './art-slots.js';
export * from './art-slot-names.js';
// The addresses vulnerability scanners try, which no Hevalo page can ever be.
export * from './scanner-paths.js';
// Taking Hevalo offline for a while from the admin, and what people see meanwhile.
export * from './maintenance.js';
export * from './brief-outage.js';
// The countries Hevalo is not offered in, and how the edge and the server say so.
export * from './regions.js';
// What some countries keep from younger teens, and the age an account of one's own starts at there.
export * from './country-rules.js';
// Asking people on an old phone app to update it, or offering the newer one.
export * from './app-update.js';
export * from './logo-days.js';
/** The multiplayer learning games: the word games' letter rules, the engine's contract, the game room and The Last Letter. */
export * from './games/letters.js';
export * from './games/multi/games.js';
export * from './games/multi/rules.js';
export * from './games/multi/view.js';
export * from './games/last-letter/rules.js';
export * from './games/last-letter/learn.js';
export * from './games/last-letter/slip.js';

/** The games where players write their own Kurdish: what a clue or a guess may be, and Impostor's rules. */
export * from './games/clues.js';
export * from './games/multi/order.js';
export * from './games/impostor/rules.js';
export * from './games/impostor/couch.js';

/** Şeva Pirsan, the quiz night: a host presents, players answer on their own phones, a podium at the end. */
export * from './games/quiz/rules.js';
export * from './games/quiz/deck.js';
export * from './pending-signup.js';

/** How a notification is sorted into the list's filters and pictured at the end of its row. */
export * from './notices.js';
export { GLASS, bendAt, bendImage, bezelFor, glassField, lensBendAt, roundedEdge, shineAt, shineImage, veilAt, veilImage, type GlassField, type GlassShape } from './glass.js';
export * from './counts.js';

/** Parental controls: the options a parent has, the pause they make, and the codes that connect a parent and a teen. */
export * from './parental.js';
/** A day in milliseconds and the time-zone check, for everything that counts in days or in someone's own zone. */
export * from './time.js';
/** The string hash every app and the server compute alike, for choices that must agree everywhere. */
export * from './stable-hash.js';
/** Families and child profiles: who may be in a family, a child's ages, and the codes and PIN that sign a child in. */
export * from './family.js';
/** Icons Hevalo draws itself in the icon family's weight, where the family has none for the job. */
export * from './glyphs.js';
/** When staff may read letters and private chats: reports, automatic flags, and safety reviews, each on the Access log. */
export * from './message-access.js';

/** The colouring game: its pictures, and which colour each part of one asks for. */
export { COLOURING_PICTURES, PAINT_IDS, type ColouringPart, type ColouringPicture, type PaintId } from './art/colouring/pictures.js';
export { OUTLINE as COLOURING_OUTLINE, SHEET as COLOURING_SHEET, type Layer as ColouringLayer } from './art/colouring/draw.js';
export { FIRST_PAINTS, dealColouring, onlyHeard, paintsAt, picturesAt, type ColouringRound } from './games/colouring/rules.js';
