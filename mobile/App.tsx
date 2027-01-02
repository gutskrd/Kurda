import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
  getStateFromPath,
  useLinkTo,
  useIsFocused,
  useNavigation,
  useNavigationContainerRef,
  type InitialState,
  type LinkingOptions,
  type Theme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { inviteRoutePath, isWordSetId } from '@kurda/shared';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { layout } from './src/theme/tokens';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { ReduceMotion, ReducedMotionConfig } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/auth/AuthContext';
import { AccountGateProvider, GuestWall, useAccountGate } from './src/auth/AccountGate';
import { AUTH_INITIAL_ROUTE, type AuthStackParamList } from './src/navigation/authStack';
import { legacyTabPath, linkingScreens, type TabName } from './src/navigation/tabs';
import { holdLink, launchLink, launchLinkKeeper, linkHolding, linkIsHeld, takeHeldLink } from './src/navigation/heldLink';
import { useRestartOnAccountSwitch } from './src/navigation/accountSwitch';
import { carryOnWith } from './src/navigation/afterSheets';
import { pageIsThere, usePageComing, useTabToBuild } from './src/navigation/pageComing';
import { tabsAreGone, tabsAreUp, tabsOf, whenTabsUp } from './src/navigation/tabsUp';
import { firstRunRouter, rootRouter } from './src/navigation/returnTo';
import { card, heldCard, stackOptions } from './src/navigation/stackOptions';
import { backFrom } from './src/navigation/pageBack';
import { pageLayout } from './src/navigation/pages';
import { TabShell } from './src/navigation/TabShell';
import type { TabScreens } from './src/navigation/nativeTabs';
import { prepareAudioSession } from './src/recording/audioSession';
import { MenuProvider, SideMenu, type MenuGroup } from './src/navigation/SideMenu';
import { PanelAhead } from './src/navigation/PanelAhead';
import { SafeAreaFloor } from './src/navigation/SafeAreaFloor';
import { useCloseOnBlur } from './src/navigation/edgePanel';
import { SlideProvider, SocialSlide } from './src/social/SocialSlide';
import { Entrance, LaunchScreen } from './src/navigation/LaunchScreen';
import { useLaunch } from './src/navigation/launch/useLaunch';
import {
  chatRouteId,
  dictionaryWordRouteId,
  friendGardenRouteId,
  groupThreadRouteId,
  libraryPostRouteId,
  postRouteId,
  settingsPageRouteId,
  userProfileRouteId,
  type RootNavigation,
  type RootStackParamList,
} from './src/navigation/rootStack';
import { ForgotPasswordForm, ForgotPasswordScreen } from './src/screens/auth/ForgotPasswordScreen';
import { FirstRunFlow } from './src/screens/auth/FirstRunFlow';
import { PlusScreen } from './src/plus/PlusScreen';
import { CheckoutProvider } from './src/checkout/CheckoutProvider';
import { CheckoutWake } from './src/checkout/CheckoutWake';
import { PLUS_PAGE_OPEN } from './src/plus/open';
import { VerifyEmailScreen } from './src/screens/auth/VerifyEmailScreen';
import { BirthDatePromptScreen } from './src/screens/auth/BirthDatePromptScreen';
import { AgeStopScreen } from './src/screens/auth/AgeStopScreen';
import { CivakScreen } from './src/feed/CivakScreen';
import { SavedScreen } from './src/feed/SavedScreen';
import { EditProfileScreen } from './src/profile/EditProfileScreen';
import { LoginScreen } from './src/screens/auth/LoginScreen';
import { ClaimAccountScreen } from './src/screens/auth/ClaimAccountScreen';
import { SignInModal } from './src/screens/auth/SignInModal';
import { LearnScreen } from './src/learn/LearnScreen';
import { DictionaryScreen } from './src/screens/DictionaryScreen';
import { EntryDetail } from './src/dictionary/EntryDetail';
import { AlphabetScreen } from './src/alphabet/AlphabetScreen';
import { WordSetScreen } from './src/words/WordSetScreen';
import { WordsScreen } from './src/words/WordsScreen';
import { QuestsScreen } from './src/quests/QuestsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { LessonPlayerScreen, SessionLoading } from './src/lesson/LessonPlayerScreen';
import { DownloadsScreen } from './src/offline/DownloadsScreen';
import { OfflineProvider } from './src/offline/OfflineProvider';
import { PracticeScreen } from './src/practice/PracticeScreen';
import { PracticeHubScreen } from './src/practice/PracticeHubScreen';
import { JumpTestScreen } from './src/coursemap/JumpTestScreen';
import { NextLessonScreen } from './src/learn/NextLessonScreen';
import { firstLessonComing, firstLessonPath, lookUpFirstLesson, startsOnRoad, takeFirstLesson } from './src/learn/firstLesson';
import { RoadBuilder } from './src/road/RoadBuilder';
import { RoadDraftApplier } from './src/road/RoadDraftApplier';
import { ShopScreen } from './src/shop/ShopScreen';
import { GameFeedbackHost } from './src/feedback/GameFeedbackHost';
import { ReactionVoices } from './src/characters/ReactionCaption';
import { ActionSheetHost } from './src/theme/ActionSheetHost';
import { QuestionHost } from './src/theme/QuestionHost';
import { ClearHost } from './src/feed/page/ClearView';
import { BehindWheel, WheelHost } from './src/theme/Wheel';
import { pagesOpen } from './src/navigation/frontPage';
import { RefreshedNotice } from './src/shop/RefreshedItems';
import { LeagueScreen } from './src/leagues/LeagueScreen';
import { RankingsScreen } from './src/leagues/RankingsScreen';
import { BadgesScreen } from './src/badges/BadgesScreen';
import { FriendGardenScreen } from './src/garden/FriendGardenScreen';
import { TogetherScreen } from './src/together/TogetherScreen';
import { GardenScreen } from './src/garden/GardenScreen';
import { BadgeCelebrationHost } from './src/badges/BadgeCelebrationHost';
import { PeopleScreen } from './src/social/PeopleScreen';
import { FollowRequestsScreen } from './src/social/FollowRequestsScreen';
import { SocialScreen } from './src/social/SocialScreen';
import { SearchScreen } from './src/search/SearchScreen';
import { MessagesScreen } from './src/messages/MessagesScreen';
import { LettersScreen } from './src/letters/LettersScreen';
import { LetterThreadScreen } from './src/letters/LetterThreadScreen';
import { LETTER_LINKS } from './src/letters/links';
import { WEB_PATH_LINKS } from './src/navigation/webPaths';
import { LetterWidgetScreen } from './src/widget/LetterWidgetScreen';
import { LetterWidgetSync } from './src/widget/LetterWidgetSync';
import { UnreadProvider, useUnread } from './src/messages/unread';
import { PublicProfileScreen } from './src/social/PublicProfileScreen';
import { FriendCodeScreen } from './src/social/FriendCodeScreen';
import { ScanCodeScreen } from './src/social/ScanCodeScreen';
import { MemoryMakeScreen } from './src/roj/MemoryMakeScreen';
import { JointScreen } from './src/joint/JointScreen';
import { JointStart } from './src/joint/JointStart';
import { openBoardFrom, showPostFrom } from './src/joint/ways';
import { RojMakeScreen } from './src/roj/RojMakeScreen';
import { RojScreen } from './src/roj/RojScreen';
import { ChatScreen } from './src/chat/ChatScreen';
import { OutboxHost } from './src/chat/outbox';
import { ChatsOnPhone } from './src/messages/onPhone';
import { GroupThreadScreen } from './src/groups/GroupThreadScreen';
import { GroupMembersScreen } from './src/groups/GroupMembersScreen';
import { GroupEditScreen } from './src/groups/GroupEditScreen';
import { GroupRequestsScreen } from './src/groups/GroupRequestsScreen';
import { GroupBansScreen } from './src/groups/GroupBansScreen';
import { addressOnArrival } from './src/push/arrival';
import { PushRegistration } from './src/push/PushRegistration';
import { ReconsentPrompt } from './src/legal/ReconsentPrompt';
import { HumanCheck } from './src/auth/HumanCheck';
import { PushHost } from './src/push/PushHost';
import { EventQuestsScreen } from './src/events/EventQuestsScreen';
import { EventThemeProvider, useEventTheme } from './src/theme/EventThemeContext';
import { I18nProvider, useI18n } from './src/i18n/I18nContext';
import { useOnboarding } from './src/onboarding/introSteps';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { useReducedMotion } from './src/a11y/useReducedMotion';
import { OfflineBanner } from './src/net/OfflineBanner';
import { NoticeToasts } from './src/theme/NoticeToasts';
import { AppErrorBoundary } from './src/errors/AppErrorBoundary';
import { LastResort } from './src/errors/LastResort';
import { noteScreen } from './src/errors/crashReporting';
import { soundsFor } from './src/feedback/soundsAhead';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { SettingsPageScreen } from './src/settings/SettingsPageScreen';
import { BlockedUsersScreen } from './src/social/BlockedUsersScreen';
import { CommunityPostScreen } from './src/feed/community/CommunityPostScreen';
import { QuietedScreen } from './src/feed/QuietedScreen';
import { MyReportsScreen } from './src/reports/MyReportsScreen';
import { ReportReasonScreen } from './src/reports/ReportReasonScreen';
import { ReportScreen } from './src/reports/ReportScreen';
import { AccountStandingScreen } from './src/reports/AccountStandingScreen';
import { VaultScreen } from './src/vault/VaultScreen';
import { SuspensionScreen } from './src/reports/SuspensionScreen';
import { SocialOverlays } from './src/reports/SocialOverlays';
import { WordleScreen } from './src/wordle/WordleScreen';
import { WordleBattleScreen } from './src/wordle/WordleBattleScreen';
import { RhymeTrainingScreen } from './src/rhyme/RhymeTrainingScreen';
import { RhymeMatchScreen } from './src/rhyme/RhymeMatchScreen';
import { LastLetterScreen } from './src/lastletter/LastLetterScreen';
import { ImpostorScreen } from './src/impostor/ImpostorScreen';
import { RaceScreen } from './src/race/RaceScreen';
import { BuildSentenceScreen } from './src/games/BuildSentenceScreen';
import { GamesScreen } from './src/games/GamesScreen';
import { WhoAmIScreen } from './src/whoami/WhoAmIScreen';
import { QuizScreen } from './src/quiz/QuizScreen';
import { ColouringScreen } from './src/colouring/ColouringScreen';
import { MemoryThiefScreen } from './src/games/MemoryThiefScreen';
import { HearItScreen } from './src/games/HearItScreen';
import { DetectiveScreen } from './src/games/DetectiveScreen';
import { FlightScreen } from './src/games/flight/FlightScreen';
import { MemeDetailScreen } from './src/memes/MemeDetailScreen';
import { TagsScreen } from './src/tags/TagsScreen';
import { ChangeUsernameScreen } from './src/username/ChangeUsernameScreen';
import { ChangePasswordScreen } from './src/security/ChangePasswordScreen';
import { DevicesScreen } from './src/security/DevicesScreen';
import { LibraryPostScreen } from './src/library/LibraryPostScreen';
import { ComposeScreen } from './src/composer/ComposeScreen';
import { overNew } from './src/composer/newPost';
import { StoriesScreen } from './src/stories/StoriesScreen';
import { BookChapterScreen } from './src/book/BookChapterScreen';
import { BookScreen } from './src/book/BookScreen';
import { StoryReaderScreen } from './src/stories/StoryReaderScreen';
import { StoryGameScreen } from './src/stories/StoryGameScreen';
import { RiddlesScreen } from './src/lore/RiddlesScreen';
import { RiddleScreen } from './src/lore/RiddleScreen';
import { RiddleAnswerScreen } from './src/lore/RiddleAnswerScreen';
import { ProverbsScreen } from './src/lore/ProverbsScreen';
import { ProverbScreen } from './src/lore/ProverbScreen';
import { ProverbRoundScreen } from './src/lore/ProverbRoundScreen';
import { leaveLinked } from './src/navigation/leaveLinked';
import { NotificationsScreen } from './src/notifications/NotificationsScreen';
import { RealtimeProvider } from './src/realtime/RealtimeProvider';
import { AccountWatch } from './src/reports/AccountWatch';
import { InviteBanner } from './src/play/InviteBanner';
import { ArtOverridesLoader } from './src/art/ArtOverridesLoader';
import { MaintenanceScreen } from './src/maintenance/MaintenanceScreen';
import { onMaintenanceOver, useMaintenance } from './src/maintenance/maintenance';
import { UpdateHost } from './src/update/UpdateScreen';
import { onUpdateLifted, useAppUpdate } from './src/update/appUpdate';
import { noteCurrentRoute } from './src/navigation/currentRoute';
import { ParentalWall } from './src/parental/ParentalNote';
import { PauseHost } from './src/parental/PauseScreen';
import { SupervisionProvider } from './src/parental/supervision';
import { ChildRoot } from './src/family/ChildRoot';
import { ChildCodeScreen } from './src/family/ChildCodeScreen';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const RootStack = createNativeStackNavigator<RootStackParamList>();

const PREFIXES = [Linking.createURL('/'), 'hevalo://', 'https://hevalo.app'];

/**
 * Where a link opened from outside the app lands. Game route paths come from `inviteRoutePath`, so they always match
 * the invite links the apps share; a mismatch would only show on the recipient's phone. `?id=…` needs no
 * `:param`, since React Navigation passes query parameters through as route params.
 *
 * An iPhone hands over the hevalo.app links that web/public/.well-known/apple-app-site-association names, which
 * navigation/sharedLinks.test.ts holds to what the app shares. Android does once assetlinks.json stands beside it, which
 * needs the signing certificate's SHA-256 (docs/app-store/launch.md); until then a tapped link opens the website there.
 */
const linking: LinkingOptions<RootStackParamList> = {
  // `hevalo://` is the scheme app.json registers. Do not use `kurda://`: phones never hand it to the app.
  prefixes: PREFIXES,
  getInitialURL: launchLink(addressOnArrival, PREFIXES, (path) => (getStateFromPath(legacyTabPath(path), linking.config)?.routes.length ?? 0) > 1),
  // Old addresses (`hevalo://play`, `hevalo://inbox`, the website's `/app/games`) are rewritten to their current places
  // first (navigation/tabs.ts, `legacyTabPath`).
  getStateFromPath: (path, options) => getStateFromPath(legacyTabPath(path), options),
  config: {
    // A link opens its screen over the tabs, so back has somewhere to go.
    initialRouteName: 'Tabs',
    screens: {
      Tabs: { screens: linkingScreens() },
      // The games at the website's address; an invite link's `?code=` arrives as its param.
      Games: 'app/games',
      // Search, a lesson, practice, the words, a riddle, the menu's places and the solo games at the website's addresses,
      // the phone's older ones kept as aliases.
      ...WEB_PATH_LINKS,
      // A shared profile (Profile → Share) opens in the app for anyone who has it; a friend code's `/add/<id>` is rewritten
      // to it first (navigation/tabs.ts).
      UserProfile: 'app/users/:userId',
      // A friend's garden at the website's address, opened from their profile and from a visit's notice.
      FriendGarden: 'app/gardens/:userId',
      // The website's rankings and its league; its old league, ranks and season addresses are rewritten to these.
      Rankings: 'app/rankings',
      LeagueTable: 'app/rankings/league',
      // The website's "your next lesson", where a new account lands.
      NextLesson: 'app/learn/next',
      // Hevalo+ at the website's address, while there is a page to open (plus/open.ts).
      ...(PLUS_PAGE_OPEN ? { Plus: 'app/plus' } : {}),
      // The gift vault at the website's address; it leaves at once for anyone it is never for.
      Vault: 'app/vault',
      // The two former games, at the lessons' own addresses (the website's too); their old `app/games/…` addresses are
      // rewritten to these (navigation/tabs.ts).
      BuildSentence: 'app/learn/practice/build-sentence',
      HearIt: 'app/learn/practice/hear-it',
      // The website's alphabet, `?script=ckb` included, opens the phone's.
      Alphabet: 'app/alphabet',
      WordleBattle: inviteRoutePath('wordle-battle'),
      RhymeMatch: inviteRoutePath('rhyme-match'),
      LastLetter: inviteRoutePath('last-letter'),
      Impostor: inviteRoutePath('impostor'),
      WhoAmI: inviteRoutePath('who-am-i'),
      Quiz: inviteRoutePath('quiz'),
      // `/app/games/stories?id=…` is a game to join; without an id it is the library.
      Stories: inviteRoutePath('stories'),
      // A story's address; the website's `/app/learn/stories/:slug` is rewritten to it (navigation/tabs.ts).
      StoryReader: 'app/games/stories/:slug',
      Book: 'app/book',
      BookChapter: { path: 'app/book/:chapter', parse: { chapter: (c: string) => (c === 'back' ? c : Number(c)) } },
      // Riddles and proverbs at the website's addresses, so a shared one opens here.
      Riddles: 'app/learn/riddles',
      Proverbs: 'app/learn/proverbs',
      Proverb: 'app/learn/proverbs/:slug',
      // A shared post, at the address the website gives written and picture posts.
      LibraryPost: 'app/library/:postId',
      MemeDetail: 'app/dimen/:postId',
      // The letters and a correspondence at the website's addresses, which the letter widget opens; a notification names
      // its bird on the window's (`app/letters?bird=…`, letters/links.ts).
      ...LETTER_LINKS,
    },
  },
};

/** A page lies over the tabs well within this once it is opened; the stack says so sooner. */
const PAGE_LAID_MS = 500;

/**
 * Opens a link that arrived before sign-in (navigation/heldLink.ts) once the signed-in screens exist; an unplaceable
 * path is dropped, landing on Home as it would anyway. Without one, a new account opens its first lesson over Learn
 * (learn/firstLesson.ts), as on the website; one whose road says they already know some Kurdish lands on the road
 * instead, where it offers the test to skip what they know. The tabs stay covered until the lesson lies over them, so
 * nobody who asked for a lesson is shown anything else first.
 */
function OpenHeldLink(): React.JSX.Element | null {
  const linkTo = useLinkTo();
  const { client, user } = useAuth();
  const coming = usePageComing();
  const [lesson] = useState(firstLessonComing);
  const [onRoad] = useState(() => startsOnRoad(user));
  // For an account that had more to answer before it came here; anybody else's is being looked up already.
  const lookUp = useEffectEvent(() => lookUpFirstLesson(client, user));
  useEffect(() => lookUp(), []);
  const go = useEffectEvent((path: string) => {
    try {
      linkTo(path);
    } catch {
      // Not a screen this version of the app has.
    }
  });
  useEffect(() => {
    let live = true;
    const open = async (): Promise<void> => {
      const path = takeHeldLink();
      const firstLesson = takeFirstLesson();
      if (path) go(legacyTabPath(path));
      else if (firstLesson) {
        go('/learn?view=lessons');
        const lessonPath = onRoad ? null : await firstLessonPath();
        if (lessonPath && live) go(lessonPath);
      }
      setTimeout(pageIsThere, PAGE_LAID_MS);
    };
    const cancel = whenTabsUp(() => void open());
    return () => {
      live = false;
      cancel();
    };
  }, [onRoad]);
  if (!lesson || !coming) return null;
  return (
    <View style={StyleSheet.absoluteFill} testID="first-lesson-cover">
      <SessionLoading onExit={pageIsThere} />
    </View>
  );
}

/**
 * The profile menu: everywhere the five tabs have no room for, such as the shop, settings, saved items and the league,
 * one tap from the profile where people look for their own things. Writing and Pictures open Home on that half of the
 * wall. The Shop row counts unopened gifts, as the dot on the Profile tab and the menu button marks them, and Friends the
 * new followers. Rows needing an account go through the gate (auth/AccountGate), so a guest gets the offer to make one
 * rather than a screen that cannot load.
 */
function useMenuGroups(navigation: RootNavigation, require: ReturnType<typeof useAccountGate>['require']): MenuGroup[] {
  const { gifts, followers } = useUnread().counts;
  // The events page only while one runs; between events it could only say "check back soon".
  const eventLive = useEventTheme().event !== null;
  return [
    {
      titleKey: null,
      links: [
        {
          key: 'friends',
          labelKey: 'nav.friends',
          icon: 'people',
          badge: followers || undefined,
          onPress: () => require('friends') && navigation.navigate('Friends'),
        },
      ],
    },
    {
      titleKey: 'nav.menu.discover',
      links: [
        { key: 'writing', labelKey: 'civak.section.writing', icon: 'book', onPress: () => navigation.navigate('Tabs', { screen: 'Home', params: { section: 'gotin' } }) },
        { key: 'pictures', labelKey: 'civak.section.pictures', icon: 'image', onPress: () => navigation.navigate('Tabs', { screen: 'Home', params: { section: 'dimen' } }) },
        ...(eventLive ? [{ key: 'events', labelKey: 'events.title', icon: 'star', onPress: () => navigation.navigate('EventQuests') } as const] : []),
        { key: 'rankings', labelKey: 'rankings.title', icon: 'trophy', onPress: () => require('league') && navigation.navigate('Rankings') },
      ],
    },
    {
      titleKey: 'nav.menu.yours',
      links: [
        { key: 'saved', labelKey: 'saved.title', icon: 'bookmark', onPress: () => require('save') && navigation.navigate('Saved') },
        { key: 'badges', labelKey: 'badges.title', icon: 'medal', onPress: () => navigation.navigate('Badges') },
        // Its own glyph, since the star belongs to the events row.
        { key: 'tags', labelKey: 'tags.title', icon: 'tag', onPress: () => require('profile') && navigation.navigate('Tags') },
        { key: 'shop', labelKey: 'profile.shop', icon: 'cart', badge: gifts || undefined, onPress: () => require('shop') && navigation.navigate('Shop') },
        { key: 'settings', labelKey: 'settings.title', icon: 'gear', onPress: () => navigation.navigate('Settings') },
      ],
    },
  ];
}


/**
 * What each tab shows. Home and Learn take the half of the wall, or the view, to open on and clear it once shown; with
 * chat switched off by a parent, Messages is one calm page rather than a list the server refuses.
 */
const tabScreens: TabScreens = {
  Home: ({ route, setParams }) => (
    <CivakScreen
      section={route.params?.section}
      kind={route.params?.kind}
      tag={route.params?.tag}
      onFilterShown={() => setParams({ section: undefined, kind: undefined, tag: undefined })}
    />
  ),
  Learn: ({ route, setParams }) => (
    <LearnScreen
      view={route.params?.view}
      onViewShown={() => setParams({ view: undefined })}
      editRoad={route.params?.editRoad === true}
      onEditRoadShown={() => setParams({ editRoad: undefined })}
    />
  ),
  Garden: ({ route, setParams }) => <GardenScreen seeds={route.params?.seeds === true} onSeedsShown={() => setParams({ seeds: undefined })} />,
  Messages: ({ route, setParams }) => <MessagesScreen view={route.params?.view} onViewShown={() => setParams({ view: undefined })} />,
  Profile: () => <ProfileScreen />,
};

const nothing = (): null => null;
const UNBUILT: TabScreens = { Home: nothing, Learn: nothing, Garden: nothing, Messages: nothing, Profile: nothing };

function SignedInTabs() {
  const navigation = useNavigation<RootNavigation>();
  const { user } = useAuth();
  const { require } = useAccountGate();
  const groups = useMenuGroups(navigation, require);
  const [menuOpen, setMenuOpen] = useState(false);
  const openMenu = useCallback(() => setMenuOpen(true), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const [slideOpen, setSlideOpen] = useState(false);
  const openSlide = useCallback(() => setSlideOpen(true), []);
  const closeSlide = useCallback(() => setSlideOpen(false), []);
  const closePanels = useCallback(() => {
    setMenuOpen(false);
    setSlideOpen(false);
  }, []);
  useCloseOnBlur(navigation, closePanels);
  // Under a first lesson lie the lessons; Home is built when it is turned to.
  const [first] = useState<TabName>(() => (firstLessonComing() && !linkIsHeld() ? 'Learn' : 'Home'));
  const toBuild = useTabToBuild(useIsFocused(), first === 'Home' || !startsOnRoad(user));
  return (
    <MenuProvider value={openMenu}>
    <SlideProvider value={openSlide}>
      {/* Unheard by a screen reader while a panel lies over it; only the iPhone keeps to the panel by itself. */}
      <View style={styles.root} aria-hidden={menuOpen || slideOpen}>
        <TabShell screens={toBuild ? UNBUILT : tabScreens} first={first} />
      </View>
      {/* The profile menu comes in from the end, the side its button is on. */}
      <PanelAhead page="Profile" open={menuOpen}>
        <SideMenu open={menuOpen} onClose={closeMenu} groups={groups} side="end" />
      </PanelAhead>
      {/* Your people, opened by Messages' new-message button: tap a friend to write to them. */}
      <PanelAhead page="Messages" open={slideOpen}>
        <SocialSlide open={slideOpen} onClose={closeSlide} />
      </PanelAhead>
    </SlideProvider>
    </MenuProvider>
  );
}

function SignedInRoot() {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const coming = usePageComing();
  useEffect(() => tabsAreGone, []);
  // A pushed page, and one whose swipe would leave a game or round under way (navigation/pages.tsx).
  return (
    <RealtimeProvider>
      {/* Unread counts for the tab bar, the bell and the profile menu. */}
      <UnreadProvider>
      <PushRegistration />
      {/* A just-earned badge gets its moment over whatever is on screen, after a game's own result. */}
      <BadgeCelebrationHost>
      {/* One account offer for every screen that finds a guest at something only an account can do. */}
      <AccountGateProvider>
      {/* The phone checkout, for a known adult: purchases from the app store, and any left unfinished, land here. */}
      <CheckoutProvider>
      <CheckoutWake />
      <RootStack.Navigator
        // The options every stack shares (navigation/stackOptions).
        screenOptions={stackOptions(reduceMotion || coming, colors.background)}
        screenListeners={({ route }) => ({ transitionEnd: route.name === 'Tabs' ? tabsAreUp : pageIsThere })}
        // A place already open is returned to, not stacked again (navigation/returnTo).
        UNSTABLE_router={rootRouter}
        // Every page recovers on its own from a crash; the tabs have one per tab.
        screenLayout={pageLayout}
      >
        <RootStack.Screen name="Tabs" component={SignedInTabs} />
      <RootStack.Screen name="Search" options={card}>
        {({ navigation }) => <SearchScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="Lesson" options={{ presentation: 'fullScreenModal' }}>
        {({ route, navigation }) => (
          // The results' ways on replace the lesson, so Back from them goes to the path, not a finished lesson.
          <LessonPlayerScreen
            lessonId={route.params.lessonId}
            courseId={route.params.courseId}
            onExit={backFrom(navigation)}
            onNext={(lessonId) => navigation.replace('Lesson', { lessonId, courseId: route.params.courseId })}
            onPractise={(exerciseIds) => navigation.replace('Practice', { exerciseIds })}
            onPath={() => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } })}
            // Over the lesson, so closing the form comes back to the offer it was opened from.
            onSaveProgress={() => navigation.navigate('ClaimAccount')}
          />
        )}
      </RootStack.Screen>
      {PLUS_PAGE_OPEN ? (
        <RootStack.Screen name="Plus" options={{ presentation: 'fullScreenModal' }}>
          {({ route, navigation }) => (
            <PlusScreen
              plan={route.params?.plan}
              from={route.params?.from}
              onClose={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs', { screen: 'Learn' }))}
              onHistory={() => navigation.navigate('SettingsPage', { page: 'purchases' })}
              onGo={(place) => {
                if (place === 'offline') navigation.navigate('Downloads');
                else if (place === 'games') navigation.navigate('Games');
                else if (place === 'host') navigation.navigate('Quiz');
                else if (place === 'family') navigation.navigate('SettingsPage', { page: 'family' });
                else if (place === 'box') navigation.navigate('Shop');
                else if (place === 'book') navigation.navigate('Book');
                else navigation.navigate('EditProfile');
              }}
            />
          )}
        </RootStack.Screen>
      ) : null}
      <RootStack.Screen name="Downloads" options={card}>
        {({ navigation }) => (
          <DownloadsScreen
            onExit={backFrom(navigation)}
            onLesson={(lessonId, courseId) => navigation.navigate('Lesson', { lessonId, courseId })}
            onLessons={() => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } })}
          />
        )}
      </RootStack.Screen>
      <RootStack.Screen name="NextLesson" options={{ presentation: 'fullScreenModal' }}>
        {({ navigation }) => (
          <NextLessonScreen
            onLesson={(lessonId, courseId) => navigation.replace('Lesson', { lessonId, courseId })}
            onLearn={() => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } })}
          />
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Practice" options={{ presentation: 'fullScreenModal' }}>
        {({ route, navigation }) => (
          <PracticeScreen
            navigation={navigation}
            exerciseIds={route.params?.exerciseIds}
            mode={route.params?.mode}
            unitId={route.params?.unitId}
            sessionId={route.params?.sessionId}
            onExit={backFrom(navigation)}
          />
        )}
      </RootStack.Screen>
      <RootStack.Screen name="RoadBuilder" options={{ presentation: 'fullScreenModal' }}>
        {({ navigation }) => <RoadBuilder onSealed={backFrom(navigation)} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="PracticeHub" options={card}>
        {({ navigation }) => <PracticeHubScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="JumpTest" options={{ presentation: 'fullScreenModal' }}>
        {({ route, navigation }) => (
          <JumpTestScreen
            courseId={route.params.courseId}
            unitId={route.params.unitId}
            onExit={backFrom(navigation)}
            onPath={() => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } })}
            onAgain={() => navigation.replace('JumpTest', route.params)}
          />
        )}
      </RootStack.Screen>
      {/*
        Guest-restricted routes sit behind the account offer (auth/AccountGate `GuestWall`), so a tap or link lands on the
        offer with a way back. Lessons, practice, the dictionary, solo games, badges, posts and profiles stay open.
      */}
      <RootStack.Screen name="Shop" options={card}>
        {({ route, navigation }) => (
          <GuestWall reason="shop" onBack={backFrom(navigation)}>
            {/* A member earns Zêr by learning, so "earn more" opens the lessons; a known adult can also get Zêr there. */}
            <ShopScreen
              getZer={route.params?.getZer}
              onExit={backFrom(navigation)}
              onEarnMore={() => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } })}
            />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Games" options={card}>
        {({ route, navigation }) => (
          <GamesScreen
            first={route.params?.game}
            code={route.params?.code}
            onCodeShown={() => navigation.setParams({ code: undefined })}
            onExit={backFrom(navigation)}
          />
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Rankings" options={card}>
        {({ route, navigation }) => (
          <GuestWall reason="league" onBack={backFrom(navigation)}>
            <RankingsScreen span={route.params?.span} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="LeagueTable" options={card}>
        {({ navigation }) => (
          <GuestWall reason="league" onBack={backFrom(navigation)}>
            <LeagueScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Badges" options={card}>
        {({ navigation }) => <BadgesScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      {/* One page per friend's garden, as per profile. */}
      <RootStack.Screen name="FriendGarden" options={card} getId={friendGardenRouteId}>
        {({ route, navigation }) => (
          <GuestWall reason="friends" onBack={backFrom(navigation)}>
            <FriendGardenScreen userId={route.params.userId} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* Circles are made of friends and family, so a guest meets the account offer here. */}
      <RootStack.Screen name="Together" options={card}>
        {({ navigation }) => (
          <GuestWall reason="friends" onBack={backFrom(navigation)}>
            <TogetherScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* One page per person, as per conversation (rootStack.userProfileRouteId). */}
      <RootStack.Screen name="People" options={card} getId={userProfileRouteId}>
        {({ route, navigation }) => <PeopleScreen userId={route.params.userId} name={route.params.name} list={route.params.list} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="FollowRequests" options={card}>
        {({ navigation }) => <FollowRequestsScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="UserProfile" options={card} getId={userProfileRouteId}>
        {({ route, navigation }) => (
          <PublicProfileScreen userId={route.params.userId} onExit={backFrom(navigation)} />
        )}
      </RootStack.Screen>
      {/* One route per person and per group (rootStack.chatRouteId). */}
      <RootStack.Screen name="Chat" options={card} getId={chatRouteId}>
        {({ route, navigation }) => (
          <GuestWall reason="message" onBack={backFrom(navigation)}>
            <ParentalWall part="chat" onBack={backFrom(navigation)}>
              <ChatScreen
                userId={route.params.userId}
                username={route.params.username}
                displayName={route.params.displayName ?? null}
                openGift={route.params.openGift}
                aboutPost={route.params.aboutPost}
                onExit={backFrom(navigation)}
              />
            </ParentalWall>
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="BlockedUsers" options={card}>
        {({ navigation }) => (
          <GuestWall onBack={backFrom(navigation)}>
            <BlockedUsersScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="QuietedUsers" options={card}>
        {({ navigation }) => (
          <GuestWall onBack={backFrom(navigation)}>
            <QuietedScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Report" options={card}>
        {({ navigation, route }) => (
          <ReportScreen
            ask={route.params.ask}
            onExit={backFrom(navigation)}
            onWhy={(why) => navigation.navigate('ReportReason', { ...route.params, why })}
          />
        )}
      </RootStack.Screen>
      <RootStack.Screen name="ReportReason" options={card}>
        {({ navigation, route }) => (
          <ReportReasonScreen
            {...route.params}
            onExit={backFrom(navigation)}
            // Sent, a report is over: both its pages close at once.
            onDone={() => {
              if (navigation.isFocused()) navigation.pop(2);
            }}
            onMine={() => navigation.navigate('MyReports')}
          />
        )}
      </RootStack.Screen>
      <RootStack.Screen name="MyReports" options={card}>
        {({ navigation }) => (
          <GuestWall onBack={backFrom(navigation)}>
            <MyReportsScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* Xezîne, the gift vault: it leaves at once for anyone it is never for (vault/VaultScreen.tsx). */}
      <RootStack.Screen name="Vault" options={card}>
        {({ navigation }) => <VaultScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="AccountStanding" options={card}>
        {({ navigation }) => (
          <GuestWall onBack={backFrom(navigation)}>
            <AccountStandingScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* Leaving unwinds past the thread, since the club is gone from under it. */}
      <RootStack.Screen name="GroupMembers" options={card} getId={({ params }) => params.groupId}>
        {({ route, navigation }) => (
          <GuestWall reason="groups" onBack={backFrom(navigation)}>
            <GroupMembersScreen
              groupId={route.params.groupId}
              onExit={backFrom(navigation)}
              onLeft={() => navigation.popTo('Tabs', { screen: 'Messages' })}
              onEdit={() => navigation.navigate('GroupEdit', { groupId: route.params.groupId })}
            />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="GroupEdit" options={card} getId={({ params }) => params.groupId}>
        {({ route, navigation }) => (
          <GuestWall reason="groups" onBack={backFrom(navigation)}>
            <GroupEditScreen groupId={route.params.groupId} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="GroupRequests" options={card} getId={({ params }) => params.groupId}>
        {({ route, navigation }) => (
          <GuestWall reason="groups" onBack={backFrom(navigation)}>
            <GroupRequestsScreen groupId={route.params.groupId} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="GroupBans" options={card} getId={({ params }) => params.groupId}>
        {({ route, navigation }) => (
          <GuestWall reason="groups" onBack={backFrom(navigation)}>
            <GroupBansScreen groupId={route.params.groupId} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="GroupThread" options={card} getId={groupThreadRouteId}>
        {({ route, navigation }) => (
          <GuestWall reason="groups" onBack={backFrom(navigation)}>
            <ParentalWall part="chat" onBack={backFrom(navigation)}>
              <GroupThreadScreen
                groupId={route.params.groupId}
                name={route.params.name}
                openGift={route.params.openGift}
                addFriends={route.params.addFriends}
                onFindPeople={() => navigation.navigate('Search')}
                onLeft={() => navigation.popTo('Tabs', { screen: 'Messages' })}
                onExit={backFrom(navigation)}
                onOpenMembers={() => navigation.navigate('GroupMembers', { groupId: route.params.groupId })}
              />
            </ParentalWall>
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* Letters by bird: a guest has no bird and sees the way to an account instead. */}
      <RootStack.Screen name="Letters" options={card}>
        {({ route, navigation }) => (
          <GuestWall reason="message" onBack={backFrom(navigation)}>
            {/* A notification's bird is cleared once the window has acted on it, so returning does not act on it again. */}
            <ParentalWall part="letters" onBack={backFrom(navigation)}>
              <LettersScreen bird={route.params?.bird} onBirdUsed={() => navigation.setParams({ bird: undefined })} onExit={backFrom(navigation)} />
            </ParentalWall>
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="LetterThread" options={card} getId={({ params }) => params.threadId}>
        {({ route, navigation }) => (
          <GuestWall reason="message" onBack={backFrom(navigation)}>
            <ParentalWall part="letters" onBack={backFrom(navigation)}>
              <LetterThreadScreen threadId={route.params.threadId} onExit={backFrom(navigation)} />
            </ParentalWall>
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="LetterWidget" options={card}>
        {({ navigation }) => (
          <GuestWall reason="message" onBack={backFrom(navigation)}>
            <ParentalWall part="letters" onBack={backFrom(navigation)}>
              <LetterWidgetScreen onExit={backFrom(navigation)} />
            </ParentalWall>
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="EventQuests" options={card}>
        {({ navigation }) => <EventQuestsScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="Notifications" options={card}>
        {({ navigation }) => (
          <GuestWall onBack={backFrom(navigation)}>
            <NotificationsScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Settings" options={card}>
        {({ navigation }) => <SettingsScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="SettingsPage" options={card} getId={settingsPageRouteId}>
        {({ route, navigation }) => <SettingsPageScreen page={route.params.page} teenId={route.params.teenId} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="Wordle" options={card}>
        {({ navigation }) => <WordleScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="WordleBattle" options={card}>
        {({ route, navigation }) => (
          <GuestWall reason="play" onBack={backFrom(navigation)}>
            <WordleBattleScreen id={route.params?.id} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Rhyme" options={card}>
        {({ navigation }) => <RhymeTrainingScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="RhymeMatch" options={card}>
        {({ route, navigation }) => (
          <GuestWall reason="play" onBack={backFrom(navigation)}>
            <RhymeMatchScreen id={route.params?.id} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="LastLetter" options={card}>
        {({ route, navigation }) => (
          <GuestWall reason="play" onBack={backFrom(navigation)}>
            <LastLetterScreen id={route.params?.id} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Impostor" options={card}>
        {({ route, navigation }) => (
          <GuestWall reason="play" onBack={backFrom(navigation)}>
            <ImpostorScreen id={route.params?.id} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Quiz" options={card}>
        {({ route, navigation }) => (
          <GuestWall reason="play" onBack={backFrom(navigation)}>
            <QuizScreen id={route.params?.id} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* Who Am I? on one phone reaches nobody else, so guests may play; its room with friends keeps the guest wall inside (whoami/WhoAmIScreen). */}
      <RootStack.Screen name="WhoAmI" options={card}>
        {({ route, navigation }) => <WhoAmIScreen id={route.params?.id} way={route.params?.way} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      {/* A solo game, open to a guest as the others are; the server lets guests race. */}
      <RootStack.Screen name="Race" options={card}>
        {({ navigation }) => <RaceScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      {/*
        The lessons' two exercises (practice/exercises.ts), opened from the practice hub or Lessons. Leaving goes back
        there, or to the hub when a link opened it (`leaveLinked`). Guests do them too.
      */}
      <RootStack.Screen name="BuildSentence" options={card}>
        {({ navigation }) => <BuildSentenceScreen onExit={() => leaveLinked(navigation, 'PracticeHub')} />}
      </RootStack.Screen>
      <RootStack.Screen name="HearIt" options={card}>
        {({ navigation }) => <HearItScreen onExit={() => leaveLinked(navigation, 'PracticeHub')} />}
      </RootStack.Screen>
      {/* A learning game is learning, like a lesson, so guests play it too (api/src/games). */}
      <RootStack.Screen name="Colouring" options={card}>
        {({ navigation }) => <ColouringScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="MemoryThief" options={card}>
        {({ navigation }) => <MemoryThiefScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="Detective" options={card}>
        {({ navigation }) => <DetectiveScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      {/* Held: a swipe while flying is part of the game, and the page has its own way out. */}
      <RootStack.Screen name="Flight" options={heldCard}>
        {({ navigation }) => <FlightScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      {/* The library is reading, which guests may do; the games behind it keep their own wall. */}
      <RootStack.Screen name="Stories" options={card}>
        {({ route, navigation }) => <StoriesScreen id={route.params?.id} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="StoryReader" options={card}>
        {({ route, navigation }) => <StoryReaderScreen slug={route.params.slug} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="Book" options={card}>
        {({ navigation }) => <BookScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="BookChapter" options={card}>
        {({ route, navigation }) => <BookChapterScreen chapter={route.params.chapter} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      {/* A game must not be left by a swipe meant to scroll the story. */}
      <RootStack.Screen name="StoryGame" options={heldCard}>
        {({ route, navigation }) => (
          <GuestWall reason="play" onBack={backFrom(navigation)}>
            <StoryGameScreen key={route.params.id} id={route.params.id} onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* Riddles and proverbs are open to guests; the proverbs' round counts a guest's day too. */}
      <RootStack.Screen name="Riddles" options={card}>
        {({ route, navigation }) => <RiddlesScreen dialect={route.params?.dialect} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="Riddle" options={card} getId={({ params }) => params.slug}>
        {({ route, navigation }) => <RiddleScreen key={route.params.slug} slug={route.params.slug} onExit={() => leaveLinked(navigation, 'Riddles')} />}
      </RootStack.Screen>
      <RootStack.Screen name="RiddleAnswer" options={card}>
        {({ route, navigation }) => <RiddleAnswerScreen key={route.params.slug} slug={route.params.slug} onExit={() => leaveLinked(navigation, 'Riddles')} />}
      </RootStack.Screen>
      <RootStack.Screen name="Proverbs" options={card}>
        {({ route, navigation }) => <ProverbsScreen dialect={route.params?.dialect} theme={route.params?.theme} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="Proverb" options={card} getId={({ params }) => params.slug}>
        {({ route, navigation }) => <ProverbScreen key={route.params.slug} slug={route.params.slug} onExit={() => leaveLinked(navigation, 'Proverbs')} />}
      </RootStack.Screen>
      {/* A round must not be left by a swipe meant to scroll its choices. */}
      <RootStack.Screen name="ProverbRound" options={heldCard}>
        {({ route, navigation }) => <ProverbRoundScreen dialect={route.params.dialect} mode={route.params.mode} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      {/* Writing or editing a post, as a page sheet: the composer says itself when it may be pulled down. */}
      <RootStack.Screen name="Compose" options={{ presentation: 'modal', gestureEnabled: false }}>
        {({ route, navigation }) => (
          <GuestWall reason="post" leading="close" onBack={backFrom(navigation)}>
            <ComposeScreen
              postId={route.params?.postId}
              startWithPictures={route.params?.pickPictures}
              start={route.params?.start}
              asMeme={route.params?.meme}
              pictures={route.params?.pictures}
              words={route.params?.words}
              onExit={backFrom(navigation)}
              {...(route.params?.over ? overNew(navigation) : null)}
            />
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* A day over the page it was opened from, which shows again as the picture is pulled down. */}
      <RootStack.Screen name="Roj" options={{ presentation: 'transparentModal', animation: reduceMotion ? 'none' : 'fade', contentStyle: { backgroundColor: 'transparent' } }}>
        {({ route, navigation }) => <RojScreen {...route.params} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      {/* The camera takes the whole screen, and a finger moving words about must not pull it away. */}
      <RootStack.Screen name="RojMake" options={{ presentation: 'fullScreenModal', gestureEnabled: false }}>
        {({ route, navigation }) => (
          <GuestWall reason="post" leading="close" onBack={backFrom(navigation)}>
            <ParentalWall part="posts" onBack={backFrom(navigation)}>
              <RojMakeScreen
                start={route.params?.with}
                card={route.params?.card}
                made={route.params?.made}
                post={route.params?.post}
                forPage={route.params?.page}
                words={route.params?.words}
                onExit={backFrom(navigation)}
              />
            </ParentalWall>
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="JointStart" options={{ presentation: 'modal' }}>
        {({ navigation }) => (
          <GuestWall reason="post" leading="close" onBack={backFrom(navigation)}>
            <ParentalWall part="posts" onBack={backFrom(navigation)}>
              <JointStart onOpen={openBoardFrom(navigation)} onExit={backFrom(navigation)} />
            </ParentalWall>
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* The page friends draw on together takes the whole screen, and a line begun at its edge must not pull it away. */}
      <RootStack.Screen name="Joint" options={{ presentation: 'fullScreenModal', gestureEnabled: false }}>
        {({ route, navigation }) => (
          <GuestWall reason="post" leading="close" onBack={backFrom(navigation)}>
            <ParentalWall part="posts" onBack={backFrom(navigation)}>
              <JointScreen key={route.params.boardId} boardId={route.params.boardId} on={route.params.on} onExit={backFrom(navigation)} onPosted={showPostFrom(navigation)} />
            </ParentalWall>
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="MemoryMake" options={card}>
        {({ route, navigation }) => (
          <GuestWall reason="post" onBack={backFrom(navigation)}>
            <ParentalWall part="posts" onBack={backFrom(navigation)}>
              <MemoryMakeScreen memoryId={route.params?.memoryId} onExit={backFrom(navigation)} />
            </ParentalWall>
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* One page per post, as per person (rootStack.postRouteId). */}
      <RootStack.Screen name="MemeDetail" options={card} getId={postRouteId}>
        {({ route, navigation }) => <MemeDetailScreen postId={route.params.postId} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="EditProfile" options={card}>
        {({ navigation }) => (
          <GuestWall reason="profile" onBack={backFrom(navigation)}>
            <EditProfileScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Friends" options={card}>
        {({ navigation }) => (
          <GuestWall reason="friends" onBack={backFrom(navigation)}>
            <SocialScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* Your friend code over your profile, pulled down to close as a page sheet is (on Android the page follows the drag). */}
      <RootStack.Screen name="FriendCode" options={{ presentation: 'modal' }}>
        {({ navigation }) => (
          <GuestWall reason="friends" leading="close" onBack={backFrom(navigation)}>
            <FriendCodeScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      {/* The camera takes the whole screen; a code it reads opens that person's profile in its place. */}
      <RootStack.Screen name="ScanCode" options={{ presentation: 'fullScreenModal' }}>
        {({ navigation }) => (
          <GuestWall reason="friends" leading="close" onBack={backFrom(navigation)}>
            <ScanCodeScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Dictionary" options={card}>
        {({ navigation }) => <DictionaryScreen onBack={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="DictionaryWord" options={card} getId={dictionaryWordRouteId}>
        {({ route, navigation }) => <EntryDetail entryId={route.params.entryId} onBack={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="Alphabet" options={card}>
        {({ route, navigation }) => <AlphabetScreen script={route.params?.script} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="Words" options={card}>
        {({ navigation }) => <WordsScreen onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      {/* Over Learn, as something viewed and closed; a chest opened in it takes the whole screen. */}
      <RootStack.Screen name="Quests" options={{ presentation: 'fullScreenModal' }}>
        {({ navigation, route }) => <QuestsScreen openChest={route.params?.chest === true} onDone={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="WordSet" options={card}>
        {/* A link to a set this version lacks opens the list of sets instead. */}
        {({ route, navigation }) =>
          isWordSetId(route.params.set) ? (
            <WordSetScreen set={route.params.set} script={route.params.script} onExit={backFrom(navigation)} />
          ) : (
            <WordsScreen onExit={backFrom(navigation)} />
          )
        }
      </RootStack.Screen>
      <RootStack.Screen name="Saved" options={card}>
        {({ navigation }) => (
          <GuestWall reason="save" onBack={backFrom(navigation)}>
            <SavedScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Tags" options={card}>
        {({ navigation }) => (
          <GuestWall reason="profile" onBack={backFrom(navigation)}>
            <TagsScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="ChangeUsername" options={card}>
        {({ navigation }) => (
          <GuestWall reason="profile" onBack={backFrom(navigation)}>
            <ChangeUsernameScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="ChangePassword" options={card}>
        {({ navigation }) => (
          <GuestWall onBack={backFrom(navigation)}>
            <ChangePasswordScreen onExit={backFrom(navigation)} onSetPassword={(email) => navigation.navigate('ForgotPassword', { email })} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="Devices" options={card}>
        {({ navigation }) => (
          <GuestWall onBack={backFrom(navigation)}>
            <DevicesScreen onExit={backFrom(navigation)} />
          </GuestWall>
        )}
      </RootStack.Screen>
      <RootStack.Screen name="ForgotPassword" options={card}>
        {({ route, navigation }) => <ForgotPasswordForm email={route.params?.email} onBack={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="CommunityPost" options={card}>
        {({ route, navigation }) => <CommunityPostScreen postKey={route.params.postKey} from={route.params.grid} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      <RootStack.Screen name="LibraryPost" options={card} getId={libraryPostRouteId}>
        {({ route, navigation }) => <LibraryPostScreen postId={route.params.postId} openGift={route.params.openGift} page={Math.max(0, Math.floor(Number(route.params.page) || 0))} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      {/* A guest's two ways to an account, over the app: claiming this one, or signing in to another. Both close once the session belongs to an account. */}
      <RootStack.Screen name="ClaimAccount" options={{ presentation: 'fullScreenModal' }}>
        {({ navigation }) => (
          <ClaimAccountScreen
            presented
            onExit={backFrom(navigation)}
            onSignIn={(email) => navigation.navigate('SignIn', email ? { email } : undefined)}
            onForgotPassword={(email) => navigation.navigate('ForgotPassword', { email })}
          />
        )}
      </RootStack.Screen>
      <RootStack.Screen name="SignIn" options={{ presentation: 'fullScreenModal' }}>
        {({ route, navigation }) => <SignInModal email={route.params?.email} onExit={backFrom(navigation)} />}
      </RootStack.Screen>
      </RootStack.Navigator>
      {/* Push notifications shown while the app is open, and tapped ones routed where they belong. */}
      <PushHost />
      {/* A limit given or lifted, a hold included, shows as soon as the server says so. */}
      <AccountWatch />
      {/* Messages written without a connection go out once there is one, whichever screen is open. */}
      <OutboxHost />
      {/* The newest chats stay on the phone, so Messages opens at once and without a connection. */}
      <ChatsOnPhone />
      {/* Over every screen: an invite to play waits here until answered. */}
      <InviteBanner />
      {/* Over every screen: an arriving gift, a warning to read once. */}
      <SocialOverlays />
      </CheckoutProvider>
      </AccountGateProvider>
      </BadgeCelebrationHost>
      </UnreadProvider>
    </RealtimeProvider>
  );
}

/** The opening, and under it the screens it gives way to. */
function Root() {
  const { status, user, reaching } = useAuth();
  const onboarding = useOnboarding();
  const ready = status !== 'restoring' && onboarding.ready;
  const holding = linkHolding(status, user);
  const coming = usePageComing() && status === 'signedIn' && holding === 'none';
  const launch = useLaunch(ready, useReducedMotion(), coming);

  // A link opened before the signed-in screens exist waits for them; the launch link only for the first screens
  // (navigation/heldLink).
  const [keepLaunchLink] = useState(launchLinkKeeper);
  useEffect(() => {
    if (status === 'restoring') return;
    if (keepLaunchLink(holding)) void Linking.getInitialURL().then((url) => holdLink(url, linking.prefixes));
    if (holding === 'none') return;
    const sub = Linking.addEventListener('url', ({ url }) => holdLink(url, linking.prefixes));
    return () => sub.remove();
  }, [status, holding, keepLaunchLink]);

  // The app itself starts behind the opening. The screens before it arrive with a motion of their own, or a keyboard, so
  // they come once it leaves.
  const started = ready && (launch.phase !== 'showing' || (status === 'signedIn' && holding === 'none'));
  const covered = launch.phase !== 'gone';
  return (
    <View style={{ flex: 1 }}>
      {/* Never collapsed: the system's bars inside would be taken off the screen and put back as the opening goes. */}
      <View style={{ flex: 1 }} collapsable={false} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={covered}>
        {started ? <Screens onboarding={onboarding} /> : null}
      </View>
      {launch.phase === 'gone' ? null : <LaunchScreen phase={launch.phase} begun={launch.begun} plays={launch.plays} reaching={reaching} onDrawn={launch.drawn} onSkip={launch.skip} onGone={launch.gone} />}
    </View>
  );
}

/** Where this account is: held up, signing in, or in the app. */
function Screens({ onboarding }: { onboarding: ReturnType<typeof useOnboarding> }) {
  const { status, user, ageStop, ageStopLine, suspension, clearSuspension, ended, baseUrl } = useAuth();
  const { locale } = useI18n();
  // Past the intro, a later launch opens on the sign-in choice; the language is kept with it.
  const introSeen = (): void => onboarding.complete({ completed: true, preferredLanguage: locale });
  const reduceMotion = useReducedMotion();
  const { colors } = useTheme();

  // Refused at sign-in or refresh because the account is suspended: show the reasons and how to request a review.
  if (status === 'signedOut' && suspension) {
    return (
      <Entrance>
        <SuspensionScreen details={suspension} baseUrl={baseUrl} onBack={clearSuspension} />
      </Entrance>
    );
  }

  // Stopped at age (no account made, or one just closed): only the explanation, for as long as this phone remembers it
  // (auth/ageStop.ts), with no sign-up form to try a different year on.
  if (status === 'signedOut' && ageStop) {
    return (
      <Entrance>
        <AgeStopScreen kind={ageStop} line={ageStopLine} />
      </Entrance>
    );
  }

  if (status === 'signedOut') {
    return (
      <Entrance>
      <AuthStack.Navigator
        initialRouteName={AUTH_INITIAL_ROUTE}
        // Sign-in screens slide like the rest of the app, except under Reduce Motion.
        screenOptions={stackOptions(reduceMotion, colors.background)}
        // Each form once, and a way to sign-up goes back to its step of the first-run flow.
        UNSTABLE_router={firstRunRouter}
      >
        {/* The first launch opens on the welcome; after the intro, or signed out by the server, on the sign-in choice, with Back into the rest. */}
        <AuthStack.Screen name="Welcome">
          {(props) => <FirstRunFlow {...props} opensOn={onboarding.needsOnboarding && !ended ? 'welcome' : 'choice'} onIntroSeen={introSeen} />}
        </AuthStack.Screen>
        <AuthStack.Screen name="Login" component={LoginScreen} />
        <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        <AuthStack.Screen name="ChildCode">{({ navigation }) => <ChildCodeScreen onBack={() => navigation.goBack()} />}</AuthStack.Screen>
      </AuthStack.Navigator>
      </Entrance>
    );
  }

  // A signed-in but unverified account cannot reach the app until it enters the emailed code.
  if (user && !user.emailVerified) {
    return (
      <Entrance>
        <VerifyEmailScreen />
      </Entrance>
    );
  }

  // Then the birth month, asked once of an account without one (a Google or Apple sign-up, or an older account),
  // since what the account may do depends on it.
  if (user?.birthDateRequired === true) {
    return (
      <Entrance>
        <BirthDatePromptScreen />
      </Entrance>
    );
  }

  // A child's profile opens in child mode: only what a child may use, with nothing social anywhere (family/ChildRoot).
  if (user?.kind === 'child') {
    return (
      <Entrance>
        <ChildRoot />
        <OpenHeldLink />
      </Entrance>
    );
  }

  return (
    <Entrance>
      <SignedInRoot />
      <OpenHeldLink />
      {/* A road built before the account existed is sealed to it. */}
      <RoadDraftApplier />
      {/* The one-time rating box (and rarely the store's prompt) after a finished game. */}
      <GameFeedbackHost />
      {/* Shown once: owned shop items have new art and can be returned. */}
      <RefreshedNotice />
      {/* The Terms or the Privacy Policy changed: agree again, or delete the account. */}
      <ReconsentPrompt />
      {/* The short check the bot scoring can ask for before the next lesson, review or download. */}
      <HumanCheck />
    </Entrance>
  );
}

/** NavigationContainer and StatusBar wired to the active palette. */
function ThemedNavigation() {
  const { colors, scheme } = useTheme();
  const { rtl } = useI18n();
  const navigation = useNavigationContainerRef<RootStackParamList>();
  useEffect(() => {
    carryOnWith((action) => navigation.isReady() && navigation.dispatch(action));
    return () => carryOnWith(null);
  }, [navigation]);
  // While Hevalo is offline or this app must be updated, the screen saying so is all there is.
  const offline = useMaintenance() !== null;
  const mustUpdate = useAppUpdate()?.required === true;
  const covered = offline || mustUpdate;
  /*
   * Back from maintenance (src/maintenance), or an update requirement lifted (src/update): screens fetch what they show
   * as they open, and those underneath kept the refusal, so they are remounted from their navigation state; the person
   * stays where they were with everything fetched again.
   */
  const [opened, setOpened] = useState<{ round: number; state?: InitialState }>({ round: 0 });
  useEffect(() => {
    const reopen = (): void => setOpened((o) => ({ round: o.round + 1, state: navigation.isReady() ? navigation.getRootState() : undefined }));
    const stopOffline = onMaintenanceOver(reopen);
    const stopUpdate = onUpdateLifted(reopen);
    return () => {
      stopOffline();
      stopUpdate();
    };
  }, [navigation]);
  // A phone handed to a child, or given back, opens on the new account's home (navigation/accountSwitch).
  const { user } = useAuth();
  useRestartOnAccountSwitch(user?.id ?? null, () => setOpened((o) => ({ round: o.round + 1, state: { routes: [{ name: 'Tabs' }] } })));
  const start = tabsOf(opened.state);
  const pagesWait = start !== opened.state;
  useEffect(() => {
    if (pagesWait) return whenTabsUp(() => navigation.resetRoot(opened.state));
  }, [navigation, opened, pagesWait]);
  // The open screen, for crash reports (the route name only, never its params), for what is drawn over the stack and for its sounds.
  const onScreen = () => {
    const route = navigation.getCurrentRoute();
    noteScreen(route?.name);
    noteCurrentRoute(route);
    soundsFor(route?.name);
  };
  const openParental = useCallback(() => {
    if (navigation.isReady()) navigation.navigate('SettingsPage', { page: 'parental' });
  }, [navigation]);
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme: Theme = {
    ...base,
    colors: {
      ...base.colors,
      background: colors.background,
      card: colors.background,
      primary: colors.primary,
      text: colors.textPrimary,
      border: colors.glassBorder,
    },
  };
  return (
    <NavigationContainer
      key={opened.round}
      ref={navigation}
      initialState={start}
      linking={linking}
      theme={navTheme}
      // The screens mirror themselves in Arabic and Soranî (reports/direction.ts); the stack's slide and swipe back follow.
      direction={rtl ? 'rtl' : 'ltr'}
      onReady={onScreen}
      onStateChange={(state) => {
        onScreen();
        pagesOpen(state?.routes.length ?? 0);
      }}
    >
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {/* On an unfolded phone or a tablet the app stands in a centred column (theme/pageWidth.ts), the page's colour round it. */}
      <View style={[styles.page, { backgroundColor: colors.background }]}>
      <View style={styles.pageColumn}>
        {/*
          Inside the container and around the screens only: the fallback needs the palette and translator, and recovery
          should re-enter the navigator at its initial route, not the screen that threw. The offline banner stays outside to
          survive the crash screen. During maintenance or a required update its screen is all there is, for screen readers too.
        */}
        <BehindWheel style={{ flex: 1 }} covered={covered}>
          <AppErrorBoundary>
            <Root />
          </AppErrorBoundary>
        </BehindWheel>
        {/* A supervised teen's bedtime or used-up day, over the app but never over a lesson under way. */}
        <PauseHost onOpenControls={openParental} />
        {/* Over every screen, the crash screen included: an update the app needs or offers, and above it maintenance. */}
        <UpdateHost />
        <MaintenanceScreen />
        <OfflineBanner />
        {/* The round menu of whatever a finger holds down. */}
        <WheelHost />
        {/* A post with nothing over it. */}
        <ClearHost />
        {/* Short notices, such as a change that did not save. */}
        <NoticeToasts />
        {/* Hevalo's and Xezo's reaction lines, captioned wherever they are said. */}
        <ReactionVoices />
        {/* What every "⋯" opens on Android and the web (theme/actionSheet.ts). */}
        <ActionSheetHost />
        {/* What the app stops to ask on Android and the web (theme/Alert.ts). */}
        <QuestionHost />
      </View>
      </View>
    </NavigationContainer>
  );
}

/** Reduce Motion for what the phone's own engine moves, live: by itself it asks only as the app starts. */
function CalmMotion(): React.JSX.Element {
  return <ReducedMotionConfig mode={useReducedMotion() ? ReduceMotion.Always : ReduceMotion.Never} />;
}

export default function App() {
  // Sounds follow the ring switch from launch; a lesson or a word's recording plays through it (recording/audioSession).
  useEffect(() => {
    void prepareAudioSession();
  }, []);
  return (
    // A throw in the providers themselves still ends on a screen with a way back, not a closed app.
    <LastResort>
    {/* What a finger drags is followed by the phone's own engine from here in; a page over the screen has its own (theme/Modal). */}
    <GestureHandlerRootView style={styles.root}>
    <CalmMotion />
    {/* The keyboard, frame by frame (theme/KeyboardFollow); readied where typing is near (messages), not while the app opens. */}
    <KeyboardProvider preload={false}>
    <SafeAreaProvider>
      {/* Keeps every screen clear of the camera on a phone that reports no top inset. */}
      <SafeAreaFloor>
        <ThemeProvider>
          <I18nProvider>
            <AuthProvider>
              {/* Admin-replaced art, loaded from the first screen on. */}
              <ArtOverridesLoader />
              {/* The letter widget's token, made at sign-in and removed at any sign-out, outside the screens so none is missed. */}
              <LetterWidgetSync />
              {/* Lessons kept for offline use, and those finished offline waiting to be sent, for both roots (offline/). */}
              <OfflineProvider>
              {/* A supervised teen's limits and the minute beat, for every screen (parental/). */}
              <SupervisionProvider>
                <EventThemeProvider>
                  <ThemedNavigation />
                </EventThemeProvider>
              </SupervisionProvider>
              </OfflineProvider>
            </AuthProvider>
          </I18nProvider>
        </ThemeProvider>
      </SafeAreaFloor>
    </SafeAreaProvider>
    </KeyboardProvider>
    </GestureHandlerRootView>
    </LastResort>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  page: { flex: 1, alignItems: 'center' },
  // Clipped at its sides as a phone's screen is, so a screen waiting off to the side never shows beside it.
  pageColumn: { flex: 1, width: '100%', maxWidth: layout.page, overflow: 'hidden' },
});
