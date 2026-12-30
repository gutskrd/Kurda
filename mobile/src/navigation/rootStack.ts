import type { CompositeNavigationProp, NavigatorScreenParams } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AlphabetScript, FollowList, GameDialect, PlusFrom, PlusPlanId, PostLink, PostTag, PracticeMode, ProverbRoundMode, ReportCategory, WritingFont } from '@kurda/shared';
import type { LearnView, MessagesView } from './tabs';
import type { SettingsPageKey } from '../settings/SettingsPageScreen';
import type { PickedPicture } from '../composer/picked';
import type { GridName } from '../feed/community/open';
import type { Made, MadeCard } from '../roj/sending';
import type { ReportAsk } from '../reports/ask';

/**
 * The tabs and their params. Home takes the half and kind of the wall to open on (a link, or the menu), or the tag to open
 * Community on; Learn
 * takes the view to open on, and `editRoad` to open the road's sheet, as Home's welcome back asks;
 * Garden takes `seeds` to open its seed shop at once (the Shop's garden row, the first chest); Messages takes its view
 * too, so a notification's banner or push opens Activity.
 */
export type TabParamList = {
  Home: { section?: string; kind?: string; tag?: PostTag } | undefined;
  Learn: { view?: LearnView; editRoad?: boolean } | undefined;
  Messages: { view?: MessagesView } | undefined;
  Garden: { seeds?: boolean } | undefined;
  Profile: undefined;
};

/** How a new post starts: with the words ready to type, or as a poll. */
export type ComposeStart = 'write' | 'poll';

/** Words on their way between a post's paper and a day's painted ground, and the face they were written in. */
export interface DayWords {
  text: string;
  font?: WritingFont;
}

/** The root stack above the tab navigator, so screens like a lesson are pushed full screen over the tabs. */
export type RootStackParamList = {
  /**
   * The tab shell. From a screen above it, return to a tab with `popTo('Tabs', { screen: 'Messages' })`:
   * `navigate('Tabs', …)` would push a second tab shell, and naming the tab alone only works from inside the tabs.
   */
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  /** Search, over wherever it was opened from: people, posts, words, lessons and games. */
  Search: undefined;
  /** The games (games/GamesScreen), over the garden whose button opens them: `game` is the one to start on, `code` an invite link's, for Join with a code. */
  Games: { game?: string; code?: string } | undefined;
  /**
   * `courseId`: the course the lesson was opened from, so its results can offer the next lesson. A link knows no
   * course, and its results offer none.
   */
  Lesson: { lessonId: string; courseId?: string };
  /** Finds the lesson Learn would start and opens it in its place (learn/NextLessonScreen): a new account's first. */
  NextLesson: undefined;
  /** The units this phone keeps for offline use, whose lessons open from here with no connection (offline/DownloadsScreen). */
  Downloads: undefined;
  /**
   * Hevalo+: what members get, the plans and their checkout (plus/PlusScreen); `plan` is the one chosen as it opens, and
   * `from` the feature that led there, whose reason is told first.
   */
  Plus: { plan?: PlusPlanId; from?: PlusFrom } | undefined;
  /**
   * A practice session, started at once. `exerciseIds`: practise these rather than what is due; `mode`: another kind of
   * practice from the hub, with `unitId` for a unit's review; `sessionId`: a review left part-way through, resumed.
   */
  Practice: { exerciseIds?: string[]; mode?: PracticeMode; unitId?: string; sessionId?: string } | undefined;
  /** Practice's hub: the one thing most worth doing now, and every other kind of practice (practice/PracticeHubScreen). */
  PracticeHub: undefined;
  /** The short test that jumps ahead on the path to `unitId` (coursemap/JumpTestScreen). */
  JumpTest: { courseId: string; unitId: string };
  /** Building or rebuilding your own road with an account, over the app (road/RoadBuilder). */
  RoadBuilder: undefined;
  /** `getZer`: open on the Zêr packs, from a "Get Zêr" elsewhere. */
  Shop: { getZer?: boolean } | undefined;
  /** Xezîne, the gift vault, from your own gifts or the shop: a member sells gifts back to Hevalo (vault/VaultScreen). */
  Vault: undefined;
  /** The most XP this week, this season or of all time; this week opens with your league (leagues/RankingsScreen). */
  Rankings: { span?: 'week' | 'season' | 'all' } | undefined;
  /** The whole league this week: the ladder, the goal ring and the group's table (leagues/LeagueScreen). */
  LeagueTable: undefined;
  /** Older names, opened as Rankings (navigation/returnTo.ts `RENAMED`): the league on this week, the season on its own. */
  League: undefined;
  Ranks: { game?: string } | undefined;
  Season: undefined;
  /** Every badge by family, and the three for the profile. */
  Badges: undefined;
  /**
   * Somebody else's profile. Not 'Profile': a name resolves against the nearest navigator first, so from inside the
   * tabs it would open your own profile tab and drop the id.
   */
  UserProfile: { userId: string };
  /** Somebody's followers, whom they follow and their friends, opened on one of the three; the title is their name. */
  People: { userId: string; name: string; list: FollowList };
  /** Who asked to follow the reader's private account. */
  FollowRequests: undefined;
  /**
   * `openGift`: a gift to unwrap as soon as the thread is open. `username` may be '' when the way in only knew the id;
   * the thread then names them from the messages.
   */
  Chat: { userId: string; username: string; displayName?: string | null; openGift?: string; aboutPost?: PostLink };
  /**
   * A day opened full screen (roj/RojScreen): yours, or a friend's with the friends after them (`userId`), or a memory
   * from a profile (`memoryId`); `itemId` is the one of them to start at, and `only` keeps to that one person.
   */
  Roj: { userId?: string; memoryId?: string; itemId?: string; only?: true } | undefined;
  /**
   * Making one for your day (roj/RojMakeScreen): the camera, unless `with` says to start from a picture or words;
   * `made` opens one again that could not be shared as it was. With `post`, from the "+", what is made may go on your
   * day or become a post, and `words` come back from the post's paper to go on the day. With `page`, from the post being
   * written, the photo goes on one of its pages.
   */
  RojMake: { with?: 'photos' | 'words'; card?: MadeCard; made?: Made; post?: true; page?: true; words?: DayWords } | undefined;
  /** Making a post together with friends (joint/JointStart): the ones not finished yet, and choosing who for a new one. */
  JointStart: undefined;
  /** The post some friends are making at the same time (joint/JointScreen); `on` where this person is known to be on it. */
  Joint: { boardId: string; on?: true };
  /** Choosing which of your days become a memory on your profile, or join the one named (roj/MemoryMakeScreen). */
  MemoryMake: { memoryId?: string } | undefined;
  /**
   * Letters by bird: your window, writing to somebody new, and your pen pals (letters/LettersScreen). A letter's
   * notification names its correspondence (`bird`), whose bird lands first.
   */
  Letters: { bird?: string } | undefined;
  /** One correspondence with a pen pal (letters/LetterThreadScreen), from Letters or from a bird's arrival in the notifications. */
  LetterThread: { threadId: string };
  /** The home-screen letter widget's page (widget/LetterWidgetScreen), from the letters screen's header. */
  LetterWidget: undefined;
  /**
   * As Chat: `openGift` to unwrap at once; `name` may be '' and is then looked up. `addFriends`: the group was just
   * made, and opens with the sheet for adding friends.
   */
  GroupThread: { groupId: string; name: string; openGift?: string; addFriends?: boolean };
  GroupMembers: { groupId: string };
  GroupEdit: { groupId: string };
  /** For a group's owner and admins: the requests to come back, and who is banned. */
  GroupRequests: { groupId: string };
  GroupBans: { groupId: string };
  EventQuests: undefined;
  Notifications: undefined;
  Settings: undefined;
  /**
   * One page of Settings: a category from its home, a parental page, or a choice behind a row
   * (settings/SettingsPageScreen). `teenId` names the teen on a parent's pages about one.
   */
  SettingsPage: { page: SettingsPageKey; teenId?: string };
  /** A child's own page in child mode (family/ChildProfile): who made the profile and who sees it, and their settings. */
  ChildProfile: undefined;
  BlockedUsers: undefined;
  QuietedUsers: undefined;
  /** A post opened from Home's Community grid, with the grid's next ones a swipe further (feed/community). */
  CommunityPost: { postKey: string; grid: GridName };
  /** Reporting somebody or something: why, then a note and thanks (opened by `useReport`, reports/ask.ts). */
  Report: { id: string; ask: ReportAsk };
  ReportReason: { id: string; ask: ReportAsk; why: ReportCategory };
  /** Your reports and what became of them (reports/MyReportsScreen). */
  MyReports: undefined;
  /** What is limited on your account and why, with "Ask for a review" (reports/AccountStandingScreen). */
  AccountStanding: undefined;
  /** Answering a copyright notice that took something of yours down (copyright/CounterNoticeScreen). */
  CounterNotice: { id: string };
  Wordle: undefined;
  /** An id when a join code, an invite or an old invite link opened it; nothing when you came to make one. */
  WordleBattle: { id?: string } | undefined;
  Rhyme: undefined;
  Race: undefined;
  /** Build a Sentence, an exercise of the lessons' practice (games/BuildSentenceScreen). */
  BuildSentence: undefined;
  /** Rengok, the colouring game (colouring/ColouringScreen). */
  Colouring: undefined;
  /** The Memory Thief (games/MemoryThiefScreen). */
  MemoryThief: undefined;
  /** Hear It, Find It, an exercise of the lessons' practice (games/HearItScreen). */
  HearIt: undefined;
  /** Detective (games/DetectiveScreen). */
  Detective: undefined;
  /** Kevok, the flight carried in the app and shown in a web view (games/flight/FlightScreen). */
  Flight: undefined;
  /** An id when a join code, an invite or an old invite link opened it; nothing when you came to make one. */
  RhymeMatch: { id?: string } | undefined;
  /** The Last Letter: an id for a room (a code, an invite, a card); nothing for the start, with friends or against Hevalo. */
  LastLetter: { id?: string } | undefined;
  /** Impostor: an id for a room (a code, an invite, a card); nothing for the start. */
  Impostor: { id?: string } | undefined;
  /**
   * Who Am I?: an id for a room with friends; nothing for the start. `way` asks for one of the game's two ways at once:
   * on this phone, or with friends online.
   */
  WhoAmI: { id?: string; way?: 'phone' | 'friends' } | undefined;
  /** Şeva Pirsan, the quiz night: an id for a room (a code, an invite, a card); nothing for the start. */
  Quiz: { id?: string } | undefined;
  /** A child's profile joining a game with others by its code (family/ChildCodeGamesScreen). */
  ChildCodeGames: undefined;
  /** An id when an invite link opened it (`/app/games/stories?id=…`): it hands over to that game. */
  Stories: { id?: string } | undefined;
  StoryReader: { slug: string };
  Book: undefined;
  /** A chapter of the book, or the pages behind them all. */
  BookChapter: { chapter: number | 'back' };
  /** A story game; opening one you are not in joins it when you may. */
  StoryGame: { id: string };
  /** The riddles (lore/RiddlesScreen), from the library's top or their address; `dialect` to open on one variety. */
  Riddles: { dialect?: GameDialect } | undefined;
  /** One riddle, by its slug (which starts with its variety); a link to it never carries the answer. */
  Riddle: { slug: string };
  /** A riddle's answer, once it is solved or asked for (lore/RiddleAnswerScreen): a link to the answer opens the riddle instead. */
  RiddleAnswer: { slug: string };
  /** The proverbs (lore/ProverbsScreen); `theme` to open on one of the shared themes. */
  Proverbs: { dialect?: GameDialect; theme?: string } | undefined;
  Proverb: { slug: string };
  /** A short round on the proverbs (lore/ProverbRoundScreen), in a variety, on one of its two kinds. */
  ProverbRound: { dialect: GameDialect; mode?: ProverbRoundMode };
  MemeDetail: { postId: string };
  Tags: undefined;
  ChangeUsername: undefined;
  /** Settings → Security: the current password, then the new one twice (security/ChangePasswordScreen). */
  ChangePassword: undefined;
  /** Settings → Security: the devices signed in to your account (security/DevicesScreen). */
  Devices: undefined;
  /**
   * The reset link, asked for while signed in: how an account that signs in with Google or Apple sets its first
   * password.
   */
  ForgotPassword: { email?: string } | undefined;
  /** The people you are friends with, and the requests in both directions (social/SocialScreen). */
  Friends: undefined;
  /** Your own friend code, large, for someone to scan (social/FriendCodeScreen), from your profile. */
  FriendCode: undefined;
  /** The camera, reading a friend code to open that person's profile (social/ScanCodeScreen). */
  ScanCode: undefined;
  /** The dictionary, opened from Learn's tools. */
  Dictionary: undefined;
  /** One word (dictionary/EntryDetail), from the dictionary, a search or another word it is related to. */
  DictionaryWord: { entryId: string };
  /** Both alphabets, opened from Learn's tools: `script` to open on one, else the reader's own dialect. */
  Alphabet: { script?: AlphabetScript } | undefined;
  /** Words to know (colours, numbers, days, months), from Learn's tools and the alphabet's last card. */
  Words: undefined;
  /** Today's quests and any chest waiting (quests/QuestsScreen); `chest` opens the waiting chests at once, from Home's day. */
  Quests: { chest?: boolean } | undefined;
  /** The learner's garden by name: the Garden tab (navigation/returnTo.ts `TABS_BY_NAME`), and a page of its own on a child's profile. */
  Garden: { seeds?: boolean } | undefined;
  /** A friend's garden, to look round, leave a warm word in and water (garden/FriendGardenScreen). */
  FriendGarden: { userId: string };
  /** Learning together: circles with a shared weekly goal, and friends' milestones to cheer (together/TogetherScreen). */
  Together: undefined;
  /** One word set; `set` is checked where the screen is drawn, since a link can carry anything. */
  WordSet: { set: string; script?: AlphabetScript };
  Saved: undefined;
  EditProfile: undefined;
  /** `openGift`: the reader's own gift given onto it, opened as the post shows (from its notice). `page`: which of its pages was being read. */
  LibraryPost: { postId: string; openGift?: string; page?: number };
  /**
   * The post composer: a new post, or `postId` to edit one of yours. `pickPictures` opens the photo library at once,
   * `start` says how it begins, `meme` makes the pictures a meme, and `pictures` and `words` are in it as it opens.
   * `over` is a post made on the "+" screen, which waits under it: closed with nothing written it shows again, and once
   * the post is up or kept as a draft both go.
   */
  Compose: { postId?: string; pickPictures?: boolean; start?: ComposeStart; meme?: boolean; pictures?: PickedPicture[]; words?: string; over?: true } | undefined;
  /** A guest making the account their own (screens/auth/ClaimAccountScreen): the sign-up form over the app. */
  ClaimAccount: undefined;
  /**
   * A guest signing in to an existing account (screens/auth/SignInModal); the sign-in replaces the guest session and
   * the modal closes itself. `email`: what was typed on the screen that sent you here, so it is not typed twice.
   */
  SignIn: { email?: string } | undefined;
};

export type RootNavigation = NativeStackNavigationProp<RootStackParamList>;

/** Navigation as a tab's own screen has it: the other tabs by name, and every screen of the root stack above them. */
export type TabNavigation = CompositeNavigationProp<BottomTabNavigationProp<TabParamList>, RootNavigation>;

/**
 * Each conversation is its own route. Without an id, navigating to Chat while a chat is on top would only swap its
 * params, turning it into another person's chat with a half-typed message still in the composer.
 */
export const chatRouteId = ({ params }: { params: RootStackParamList['Chat'] }): string => params.userId;
export const groupThreadRouteId = ({ params }: { params: RootStackParamList['GroupThread'] }): string => params.groupId;

/**
 * One page per person, as with conversations: without an id, a profile opened from a profile would replace the one in
 * front.
 */
export const userProfileRouteId = ({ params }: { params: { userId: string } }): string => params.userId;
export const friendGardenRouteId = ({ params }: { params: RootStackParamList['FriendGarden'] }): string => params.userId;

/**
 * One page per post, as per person: a post opened from another post is pushed over it, rather than loading into its page
 * and taking that page's comment draft with it.
 */
export const postRouteId = ({ params }: { params: { postId: string } }): string => params.postId;

/** As `postRouteId`, with a gift given onto the post on a page of its own, so the gift unwraps as that page opens. */
export const libraryPostRouteId = ({ params }: { params: RootStackParamList['LibraryPost'] }): string =>
  params.openGift ? `${params.postId}:${params.openGift}` : params.postId;

/** One page per word, so a related word is pushed over the one it was opened from and back returns to that. */
export const dictionaryWordRouteId = ({ params }: { params: RootStackParamList['DictionaryWord'] }): string => params.entryId;

/**
 * One route per Settings page (and per teen): a page opened from another Settings page is pushed over it rather than
 * replacing it, and opening one already in the stack brings it forward.
 */
export const settingsPageRouteId = ({ params }: { params: RootStackParamList['SettingsPage'] }): string =>
  params.teenId ? `${params.page}:${params.teenId}` : params.page;
