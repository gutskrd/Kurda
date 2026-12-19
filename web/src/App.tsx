import { Suspense, lazy, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useParams, type Location } from 'react-router-dom';
// The browser's router, with each change of page carried as a view transition.
import { CarriedRouter } from './lib/viewTransition';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { arrivalHeld } from './auth/arrival';
import { MarketingLayout } from './layouts/MarketingLayout';
import { AppLayout } from './layouts/AppLayout';
import { FocusLayout } from './layouts/FocusLayout';
import { PLUS_PAGE_OPEN } from './plus/open';
import { AuthLayout } from './layouts/AuthLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppGate } from './components/AppGate';
import { RequireAccount } from './components/RequireAccount';
import { PublishedForGuests } from './components/PublishedForGuests';
import { publishedDictionary } from './layouts/navLinks';
import { Civak, Landing } from './pages/firstPages';
// The front page's sheets ship with the app's own, since its copy drawn ahead (scripts/prerender.ts) shows before any code runs.
import './landing/soon.css';
import './landing/landing.css';
import { NotFound } from './pages/NotFound';
import { FriendCodeLink } from './profile/FriendCodeLink';
import { SuspensionGate } from './reports/SuspensionGate';
// The screen shown in place of the app while Hevalo is taken offline from the admin console.
import { MaintenanceGate } from './maintenance/MaintenanceGate';
import { RegionGate } from './region/RegionGate';
// Parental controls: the usage beat for a supervised teen, and the pause screen while Hevalo rests.
import { PauseGate, SupervisionProvider } from './parental/Supervision';
import { ProfileModalProvider } from './profile/ProfileModal';
import { RealtimeProvider } from './realtime/RealtimeProvider';
import { MessagesProvider } from './chat/MessagesProvider';
import { RailProvider } from './social/RailProvider';
import { PlayProvider } from './play/PlayProvider';
import { I18nProvider, useLocale } from './i18n/I18nProvider';
import { useHeldLocation } from './i18n/heldLocation';
import { AccountLocale } from './i18n/AccountLocale';
import { RoadDraftApplier } from './road/RoadDraftApplier';

/*
 * Every other page loads when first visited. The small not-found page is static, since it must not wait for a chunk; the
 * front page and the wall load apart but are drawn in the first frame (pages/firstPages.ts). The `then(m => ({ default:
 * m.X }))` is what `lazy` needs for named exports, written out because the import specifier must stay a literal for the
 * bundler.
 */
const LibraryPostPage = lazy(() => import('./pages/LibraryPostPage').then((m) => ({ default: m.LibraryPostPage })));
const PlusPage = lazy(() => import('./plus/PlusPage').then((m) => ({ default: m.PlusPage })));
const VaultPage = lazy(() => import('./vault/VaultPage').then((m) => ({ default: m.VaultPage })));
const Saved = lazy(() => import('./pages/Saved').then((m) => ({ default: m.Saved })));
const DimenPost = lazy(() => import('./pages/DimenPost').then((m) => ({ default: m.DimenPost })));
const Games = lazy(() => import('./pages/Games').then((m) => ({ default: m.Games })));
const InvitePage = lazy(() => import('./play/InvitePage').then((m) => ({ default: m.InvitePage })));
const WinPage = lazy(() => import('./share/WinPage').then((m) => ({ default: m.WinPage })));
const Wordle = lazy(() => import('./pages/Wordle').then((m) => ({ default: m.Wordle })));
const LastLetter = lazy(() => import('./lastletter/LastLetter').then((m) => ({ default: m.LastLetter })));
const Impostor = lazy(() => import('./impostor/Impostor').then((m) => ({ default: m.Impostor })));
const Rhyme = lazy(() => import('./pages/Rhyme').then((m) => ({ default: m.Rhyme })));
const Race = lazy(() => import('./pages/Race').then((m) => ({ default: m.Race })));
const BuildSentence = lazy(() => import('./games/BuildSentence').then((m) => ({ default: m.BuildSentence })));
const MemoryThief = lazy(() => import('./games/MemoryThief').then((m) => ({ default: m.MemoryThief })));
const HearIt = lazy(() => import('./games/HearIt').then((m) => ({ default: m.HearIt })));
const PracticeHub = lazy(() => import('./practice/PracticeHub').then((m) => ({ default: m.PracticeHub })));
const Detective = lazy(() => import('./games/Detective').then((m) => ({ default: m.Detective })));
const FlightPage = lazy(() => import('./games/flight/FlightPage').then((m) => ({ default: m.FlightPage })));
const WhoAmI = lazy(() => import('./whoami/WhoAmI').then((m) => ({ default: m.WhoAmI })));
const Quiz = lazy(() => import('./quiz/Quiz').then((m) => ({ default: m.Quiz })));
const StoriesLibrary = lazy(() => import('./stories/StoriesLibrary').then((m) => ({ default: m.StoriesLibrary })));
const StoryReader = lazy(() => import('./stories/StoryReader').then((m) => ({ default: m.StoryReader })));
const StoryGame = lazy(() => import('./stories/StoryGame').then((m) => ({ default: m.StoryGame })));
// The Stories section's two other shelves: riddles and proverbs (lore/).
const RiddlesList = lazy(() => import('./lore/RiddlesList').then((m) => ({ default: m.RiddlesList })));
const RiddlePage = lazy(() => import('./lore/RiddlePage').then((m) => ({ default: m.RiddlePage })));
const RiddleAnswerPage = lazy(() => import('./lore/RiddleAnswer').then((m) => ({ default: m.RiddleAnswerPage })));
const ProverbsList = lazy(() => import('./lore/ProverbsList').then((m) => ({ default: m.ProverbsList })));
const ProverbPage = lazy(() => import('./lore/ProverbPage').then((m) => ({ default: m.ProverbPage })));
const ProverbRound = lazy(() => import('./lore/ProverbRound').then((m) => ({ default: m.ProverbRound })));
const WordleBattle = lazy(() => import('./pages/WordleBattle').then((m) => ({ default: m.WordleBattle })));
const RhymeMatch = lazy(() => import('./pages/RhymeMatch').then((m) => ({ default: m.RhymeMatch })));
const Login = lazy(() => import('./pages/Login').then((m) => ({ default: m.Login })));
const Register = lazy(() => import('./pages/Register').then((m) => ({ default: m.Register })));
const Start = lazy(() => import('./pages/Start').then((m) => ({ default: m.Start })));
const TryLesson = lazy(() => import('./try/TryLesson').then((m) => ({ default: m.TryLesson })));
const TrySave = lazy(() => import('./try/TrySave').then((m) => ({ default: m.TrySave })));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword').then((m) => ({ default: m.ForgotPassword })));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail').then((m) => ({ default: m.VerifyEmail })));
const ResetPassword = lazy(() => import('./pages/ResetPassword').then((m) => ({ default: m.ResetPassword })));
const FamilyChildLink = lazy(() => import('./pages/FamilyChildLink').then((m) => ({ default: m.FamilyChildLink })));
const Learn = lazy(() => import('./pages/Learn').then((m) => ({ default: m.Learn })));
const CourseMap = lazy(() => import('./pages/CourseMap').then((m) => ({ default: m.CourseMap })));
const Lesson = lazy(() => import('./pages/Lesson').then((m) => ({ default: m.Lesson })));
const Review = lazy(() => import('./pages/Review').then((m) => ({ default: m.Review })));
const JumpTest = lazy(() => import('./learn/JumpTest').then((m) => ({ default: m.JumpTest })));
const NextLesson = lazy(() => import('./pages/NextLesson').then((m) => ({ default: m.NextLesson })));
const Dictionary = lazy(() => import('./pages/Dictionary').then((m) => ({ default: m.Dictionary })));
const Alphabet = lazy(() => import('./pages/Alphabet').then((m) => ({ default: m.Alphabet })));
const Words = lazy(() => import('./pages/Words').then((m) => ({ default: m.Words })));
const WordSet = lazy(() => import('./pages/WordSet').then((m) => ({ default: m.WordSet })));
const Rankings = lazy(() => import('./pages/Rankings').then((m) => ({ default: m.Rankings })));
const LeaguePage = lazy(() => import('./leagues/LeaguePage').then((m) => ({ default: m.LeaguePage })));
const BadgesPage = lazy(() => import('./badges/BadgesPage').then((m) => ({ default: m.BadgesPage })));
// The learner's garden on its hill, grown with the water lessons earn.
const GardenPage = lazy(() => import('./garden/GardenPage').then((m) => ({ default: m.GardenPage })));
// A friend's garden, to look round, leave a kind word in and water.
const FriendGardenPage = lazy(() => import('./garden/FriendGardenPage').then((m) => ({ default: m.FriendGardenPage })));
const TogetherPage = lazy(() => import('./together/TogetherPage').then((m) => ({ default: m.TogetherPage })));
// The events running now, with their quests and rewards.
const EventsPage = lazy(() => import('./events/EventsPage').then((m) => ({ default: m.EventsPage })));
const Friends = lazy(() => import('./pages/Friends').then((m) => ({ default: m.Friends })));
const Search = lazy(() => import('./pages/Search').then((m) => ({ default: m.Search })));
const Profile = lazy(() => import('./pages/Profile').then((m) => ({ default: m.Profile })));
const ProfileEdit = lazy(() => import('./pages/ProfileEdit').then((m) => ({ default: m.ProfileEdit })));
const UserProfile = lazy(() => import('./pages/UserProfile').then((m) => ({ default: m.UserProfile })));
const Settings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })));
const Messages = lazy(() => import('./pages/Messages').then((m) => ({ default: m.Messages })));
const LettersPage = lazy(() => import('./letters/LettersPage').then((m) => ({ default: m.LettersPage })));
const LetterThreadPage = lazy(() => import('./letters/LetterThreadPage').then((m) => ({ default: m.LetterThreadPage })));
const Shop = lazy(() => import('./pages/Shop').then((m) => ({ default: m.Shop })));
const About = lazy(() => import('./pages/About').then((m) => ({ default: m.About })));
const CopyrightPage = lazy(() => import('./copyright/CopyrightPage').then((m) => ({ default: m.CopyrightPage })));
const Privacy = lazy(() => import('./pages/Privacy').then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import('./pages/Terms').then((m) => ({ default: m.Terms })));
const Faq = lazy(() => import('./pages/Faq').then((m) => ({ default: m.Faq })));
const HowHevaloTeaches = lazy(() =>
  import('./pages/HowHevaloTeaches').then((m) => ({ default: m.HowHevaloTeaches })),
);
// Reports and account standing (reports/): the two Settings pages, the suspension screen, and a one-time warning.
const MyReports = lazy(() => import('./reports/MyReports').then((m) => ({ default: m.MyReports })));
const AccountStanding = lazy(() => import('./reports/AccountStanding').then((m) => ({ default: m.AccountStanding })));
// App-wide pieces a visitor's first download leaves out.
const MemberNotices = lazy(() => import('./components/MemberOverlays').then((m) => ({ default: m.MemberNotices })));
const MemberChecks = lazy(() => import('./components/MemberOverlays').then((m) => ({ default: m.MemberChecks })));
const ReactionVoices = lazy(() => import('./characters/ReactionCaption').then((m) => ({ default: m.ReactionVoices })));

/** What only a member can get (components/MemberOverlays.tsx), fetched once someone is signed in. */
function ForMembers({ children }: { children: React.ReactNode }): React.JSX.Element | null {
  const { status } = useAuth();
  return status === 'signedIn' ? <Suspense fallback={null}>{children}</Suspense> : null;
}

/**
 * Hevalo's and Xezo's lines are said only in lessons and the app, so their captions and recorded takes wait until the
 * visitor first gets there, then stay for the visit.
 */
function Voices(): React.JSX.Element | null {
  const { pathname } = useLocation();
  const [needed, setNeeded] = useState(false);
  if (!needed && (pathname === '/try' || pathname === '/app' || pathname.startsWith('/app/'))) setNeeded(true);
  return needed ? (
    <Suspense fallback={null}>
      <ReactionVoices />
    </Suspense>
  ) : null;
}

/** Keeps signed-in users out of the sign-in and sign-up pages, except for the moment the page holds to see them in (auth/arrival). */
function RedirectIfAuthed({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { status } = useAuth();
  if (status === 'signedIn' && !arrivalHeld()) return <Navigate to="/app" replace />;
  return <>{children}</>;
}

/** Home is the community wall, for everyone. */
function CivakMoved(): React.JSX.Element {
  // The old address keeps working with its filter: /app/stories and /app/poems redirect through here with ?section= and ?kind=.
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/app', search }} replace />;
}

/**
 * An old address sent to its new one with its query kept: the word game's from before it was called Peyvok (a battle
 * invite's `?id=`), and Build a Sentence's and Hear It, Find It's from when they were games (a round's `?…`).
 */
function Moved({ to }: { to: string }): React.JSX.Element {
  const { search } = useLocation();
  return <Navigate to={{ pathname: to, search }} replace />;
}

/**
 * The stories' old addresses from when they were a game; the list and stories now live under Learn's Stories group, with
 * an invite's `?id=` and a story's slug kept. Story games stay at `games/stories/play/:gameId`.
 */
function StoriesMoved(): React.JSX.Element {
  const { search } = useLocation();
  const { slug } = useParams();
  return <Navigate to={{ pathname: slug ? `/app/learn/stories/${encodeURIComponent(slug)}` : '/app/learn/stories', search }} replace />;
}

/** An address the phone app used for search, a lesson or the words, sent to the website's own with its `:params` and query. */
function PhoneAddress({ to }: { to: string }): React.JSX.Element {
  const { search } = useLocation();
  const params = useParams();
  const pathname = to.replace(/:(\w+)/g, (_, name: string) => encodeURIComponent(params[name] ?? ''));
  return <Navigate to={{ pathname, search }} replace />;
}

/** The dictionary: members get the app's, with saved words; a visitor goes to the published one every visitor's link opens. */
function GuestDictionary(): React.JSX.Element {
  const locale = useLocale();
  return (
    <PublishedForGuests href={publishedDictionary(locale)} what="gate.what.course">
      <Dictionary />
    </PublishedForGuests>
  );
}

/** Paths of retired games under /app (lobbies were the page plus `?id=`), including the bare addresses some had. */
const RETIRED_GAME_PATHS = ['games/dont-say', 'games/bluff', 'games/village', 'games/kingdom', 'village', 'kingdom', 'games/what-would-you-say'] as const;

/** The routes, holding the front page while the rest of its language is on the way (i18n/heldLocation.ts). */
function DrawnRoutes(): React.JSX.Element {
  return <AppRoutes location={useHeldLocation()} />;
}

/**
 * Every address the site answers and what it draws, as its own component so the table (redirects especially) can be
 * tested. Given a `location`, it draws that address instead of the router's.
 */
export function AppRoutes({ location }: { location?: Location } = {}): React.JSX.Element {
  return (
    <Routes location={location}>
      {/* The landing page, pages about Hevalo, and old public addresses that now live in the app. */}
      <Route element={<MarketingLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/about" element={<About />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        {/* Copyright notices from anyone, and counter-notices. */}
        <Route path="/copyright" element={<CopyrightPage />} />
        <Route path="/faq" element={<Faq />} />
        {/* What the lessons are built on, with the studies; see teaching/principles.ts. */}
        <Route path="/how-hevalo-teaches" element={<HowHevaloTeaches />} />
        {/* A game's invite link: what it is and the way in (shared join-link.ts). */}
        <Route path="/join/:game/:code" element={<InvitePage />} />
        {/* A shared win: the postcard its link was drawn with, and the way in (shared win-link.ts). */}
        <Route path="/win/:kind" element={<WinPage />} />
        <Route path="/win/:kind/:detail" element={<WinPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/stories" element={<Navigate to="/app/civak?section=gotin&kind=cirok" replace />} />
      <Route path="/poems" element={<Navigate to="/app/civak?section=gotin&kind=helbest" replace />} />
      <Route path="/games" element={<Navigate to="/app/games" replace />} />
      <Route path="/search" element={<PhoneAddress to="/app/search" />} />
      <Route path="/lesson/:lessonId" element={<PhoneAddress to="/app/learn/lesson/:lessonId" />} />
      {/* A scanned friend code: that person's profile, with its Add-friend button (profile/FriendCodeLink.tsx). */}
      <Route path="/add/:id" element={<FriendCodeLink />} />

      {/* Authentication. */}
      <Route element={<AuthLayout />}>
        <Route
          path="/login"
          element={
            <RedirectIfAuthed>
              <Login />
            </RedirectIfAuthed>
          }
        />
        <Route
          path="/register"
          element={
            <RedirectIfAuthed>
              <Register />
            </RedirectIfAuthed>
          }
        />
        {/* Build your own road before anything else; open signed in too, to build it again. */}
        <Route path="/start" element={<Start />} />
        {/* Keeping what a guest learned on /try: the sign-up form, claiming the guest's own account (try/TrySave.tsx). */}
        <Route path="/try/save" element={<TrySave />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        {/* Where the emailed reset link lands (token in the query). */}
        <Route path="/reset-password" element={<ResetPassword />} />
        {/* Where the links in a parent's emails about a child's profile land: delete it, or keep an unused one. */}
        <Route path="/family/child" element={<FamilyChildLink />} />
        {/* Signed in but unverified: the only page reachable until confirmed. */}
        <Route
          path="/verify-email"
          element={
            <ProtectedRoute>
              <VerifyEmail />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* A first lesson before any account, on a guest's session (try/TryLesson.tsx), alone on the screen like any lesson. */}
      <Route element={<FocusLayout />}>
        <Route path="/try" element={<TryLesson />} />
      </Route>

      {/*
        * A lesson and a review alone on the screen, without navigation, social column or invite banner
        * (layouts/FocusLayout.tsx); the learner leaves by the lesson's ✕. A new account's first lesson
        * (pages/NextLesson.tsx) is here too, so its frame does not jump as the lesson opens.
        */}
      <Route
        path="/app"
        element={
          <AppGate>
            <FocusLayout />
          </AppGate>
        }
      >
        <Route path="learn/next" element={<RequireAccount what="gate.what.course"><NextLesson /></RequireAccount>} />
        <Route path="learn/lesson/:lessonId" element={<RequireAccount what="gate.what.course"><Lesson /></RequireAccount>} />
        <Route path="learn/review" element={<RequireAccount what="gate.what.course"><Review /></RequireAccount>} />
        <Route path="learn/review/:sessionId" element={<RequireAccount what="gate.what.course"><Review /></RequireAccount>} />
        {/* A test that jumps ahead to a later chapter, from the offer on the path (learn/JumpTest.tsx). */}
        <Route path="learn/jump/:courseId/:unitId" element={<RequireAccount what="gate.what.course"><JumpTest /></RequireAccount>} />
        {/*
          * Kevok, a game that fills the screen and draws its own way out (games/flight/FlightPage.tsx). Its small page
          * loads on a blank screen rather than the lesson's outline, then shows the loader it keeps until the flight is drawn.
          */}
        <Route
          path="games/flight"
          element={
            <RequireAccount what="gate.what.play">
              <Suspense fallback={null}>
                <FlightPage />
              </Suspense>
            </RequireAccount>
          }
        />
        {/* Hevalo+, alone on the screen with its own ✕; only while it is on sale, or to look at in development (plus/PlusPage.tsx). */}
        {PLUS_PAGE_OPEN ? <Route path="plus" element={<PlusPage />} /> : null}
      </Route>

      {/* The app, open to read; pages about you or reaching others ask for an account themselves. */}
      <Route
        path="/app"
        element={
          <AppGate>
            <AppLayout />
          </AppGate>
        }
      >
        <Route index element={<Civak />} />
        {/* Learn's Lessons group; a visitor gets the alphabet, dictionary and games and is asked for an account where courses would be (pages/Learn.tsx). */}
        <Route path="learn" element={<Learn />} />
        {/* Learn's Stories group, open to everyone; bookmarks, a kept place and the check ask for an account themselves. */}
        <Route path="learn/stories" element={<StoriesLibrary />} />
        <Route path="learn/stories/:slug" element={<StoryReader />} />
        {/* Riddles and proverbs, open to everyone; the proverbs round is a solo game, so it needs an account. */}
        <Route path="learn/riddles" element={<RiddlesList />} />
        <Route path="learn/riddles/:slug" element={<RiddlePage />} />
        <Route path="learn/riddles/:slug/answer" element={<RiddleAnswerPage />} />
        <Route path="learn/proverbs" element={<ProverbsList />} />
        <Route path="learn/proverbs/play" element={<RequireAccount what="gate.what.play"><ProverbRound /></RequireAccount>} />
        <Route path="learn/proverbs/:slug" element={<ProverbPage />} />
        {/* A course's map; the lesson, review and first lesson are above, on a screen of their own. */}
        <Route path="learn/course/:courseId" element={<RequireAccount what="gate.what.course"><CourseMap /></RequireAccount>} />
        <Route path="dictionary" element={<GuestDictionary />} />
        {/* The first thing a beginner needs, open to everyone; see pages/Alphabet.tsx. */}
        <Route path="alphabet" element={<Alphabet />} />
        {/* Every kind of practice, each a session of the review player (practice/PracticeHub.tsx). */}
        <Route path="learn/practice" element={<RequireAccount what="gate.what.course"><PracticeHub /></RequireAccount>} />
        {/* The two lesson exercises that were games: rounds checked against the learner, so they need an account; their old addresses lead here. */}
        <Route path="learn/practice/build-sentence" element={<RequireAccount what="gate.what.course"><BuildSentence /></RequireAccount>} />
        <Route path="learn/practice/hear-it" element={<RequireAccount what="gate.what.course"><HearIt /></RequireAccount>} />
        <Route path="games/build-sentence" element={<Moved to="/app/learn/practice/build-sentence" />} />
        <Route path="games/hear-it" element={<Moved to="/app/learn/practice/hear-it" />} />
        {/* The words after the letters (colours, numbers, days, months), open to everyone (pages/Words.tsx, WordSet.tsx). */}
        <Route path="learn/words" element={<Words />} />
        <Route path="learn/words/:set" element={<WordSet />} />
        <Route path="words" element={<PhoneAddress to="/app/learn/words" />} />
        <Route path="words/:set" element={<PhoneAddress to="/app/learn/words/:set" />} />
        {/* One route for both kinds; a post knows which it is. */}
        <Route path="library/:id" element={<LibraryPostPage />} />
        <Route path="civak" element={<CivakMoved />} />
        <Route path="saved" element={<RequireAccount what="gate.what.savePosts"><Saved /></RequireAccount>} />
        {/* The three old walls point at the one that replaced them, each on its own filter. */}
        <Route path="stories" element={<Navigate to="/app/civak?section=gotin&kind=cirok" replace />} />
        <Route path="poems" element={<Navigate to="/app/civak?section=gotin&kind=helbest" replace />} />
        <Route path="dimen" element={<Navigate to="/app/civak?section=dimen" replace />} />
        <Route path="dimen/:id" element={<DimenPost />} />
        {/* Learn's Games group, at the games' usual address. */}
        <Route path="games" element={<Games />} />
        {/* The phone's old names for two places, so shared links still land. */}
        <Route path="play" element={<Navigate to="/app/games" replace />} />
        <Route path="inbox" element={<Navigate to="/app/messages" replace />} />
        {/* Solo games need an account too, since the server scores every round against the player (api/src/game). */}
        <Route path="games/peyvok" element={<RequireAccount what="gate.what.play"><Wordle /></RequireAccount>} />
        <Route path="games/wordle" element={<Moved to="/app/games/peyvok" />} />
        <Route path="games/rhyme" element={<RequireAccount what="gate.what.play"><Rhyme /></RequireAccount>} />
        <Route path="games/race" element={<RequireAccount what="gate.what.play"><Race /></RequireAccount>} />
        {/* The learning games, each a round made and scored by the server. */}
        <Route path="games/memory-thief" element={<RequireAccount what="gate.what.play"><MemoryThief /></RequireAccount>} />
        <Route path="games/detective" element={<RequireAccount what="gate.what.play"><Detective /></RequireAccount>} />
        {/* Both old story addresses lead to Learn's Stories group (an invite's `?id=` and a slug kept); story games stay here and need an account. */}
        <Route path="games/stories" element={<StoriesMoved />} />
        <Route path="games/stories/:slug" element={<StoriesMoved />} />
        <Route
          path="games/stories/play/:gameId"
          element={<RequireAccount what="gate.what.play"><StoryGame /></RequireAccount>}
        />
        {/* The two games played against other people. */}
        <Route
          path="games/peyvok-battle"
          element={<RequireAccount what="gate.what.playOthers"><WordleBattle /></RequireAccount>}
        />
        <Route path="games/wordle-battle" element={<Moved to="/app/games/peyvok-battle" />} />
        <Route
          path="games/rhyme-match"
          element={<RequireAccount what="gate.what.playOthers"><RhymeMatch /></RequireAccount>}
        />
        {/* The multiplayer learning games, with friends or against Hevalo. */}
        <Route
          path="games/last-letter"
          element={<RequireAccount what="gate.what.playOthers"><LastLetter /></RequireAccount>}
        />
        <Route
          path="games/impostor"
          element={<RequireAccount what="gate.what.playOthers"><Impostor /></RequireAccount>}
        />
        {/* Links, bookmarks and invitations to retired games land on the games page rather than "page not found". */}
        {RETIRED_GAME_PATHS.map((path) => (
          <Route key={path} path={path} element={<Navigate to="/app/games" replace />} />
        ))}
        {/* Who Am I?: a solo round, or a race with friends. */}
        <Route path="games/who-am-i" element={<RequireAccount what="gate.what.play"><WhoAmI /></RequireAccount>} />
        {/* Şeva Pirsan: one host's screen, everyone's phone. */}
        <Route path="games/quiz" element={<RequireAccount what="gate.what.playOthers"><Quiz /></RequireAccount>} />
        <Route path="rankings" element={<Rankings />} />
        <Route path="rankings/league" element={<RequireAccount what="gate.what.play"><LeaguePage /></RequireAccount>} />
        {/* Game ranks and seasons have ended: their old addresses, like the league's, land on the rankings. */}
        {['leagues', 'season', 'ranks', 'ranks/:game'].map((path) => (
          <Route key={path} path={path} element={<Navigate to="/app/rankings" replace />} />
        ))}
        <Route path="badges" element={<RequireAccount what="gate.what.profile"><BadgesPage /></RequireAccount>} />
        <Route path="garden" element={<RequireAccount what="gate.what.profile"><GardenPage /></RequireAccount>} />
        <Route path="gardens/:id" element={<RequireAccount what="gate.what.profile"><FriendGardenPage /></RequireAccount>} />
        <Route path="together" element={<RequireAccount what="gate.what.course"><TogetherPage /></RequireAccount>} />
        {/* The tree grew into a garden; old links still find it. */}
        <Route path="tree" element={<Navigate to="/app/garden" replace />} />
        {/* The events running now and their quests, reached from Learn while one runs (events/EventsPage.tsx). */}
        <Route path="events" element={<RequireAccount what="gate.what.play"><EventsPage /></RequireAccount>} />
        {/* People and words from one field, open to everyone; a visitor sees what each half needs (pages/Search.tsx). */}
        <Route path="search" element={<Search />} />
        <Route path="friends" element={<RequireAccount what="gate.what.addFriends"><Friends /></RequireAccount>} />
        <Route path="messages" element={<RequireAccount what="gate.what.sendMessages"><Messages /></RequireAccount>} />
        {/* Letters by bird: pen pals met by sending a bird out (letters/LettersPage.tsx). */}
        <Route path="letters" element={<RequireAccount what="gate.what.sendMessages"><LettersPage /></RequireAccount>} />
        <Route path="letters/:threadId" element={<RequireAccount what="gate.what.sendMessages"><LetterThreadPage /></RequireAccount>} />
        <Route path="shop" element={<RequireAccount what="gate.what.buy"><Shop /></RequireAccount>} />
        {/* Xezîne, the gift vault: a member sells gifts back to Hevalo; nobody under 18 or of unknown age reaches it (vault/VaultPage.tsx). */}
        <Route path="vault" element={<RequireAccount what="gate.what.profile"><VaultPage /></RequireAccount>} />
        <Route path="profile" element={<RequireAccount what="gate.what.profile"><Profile /></RequireAccount>} />
        <Route
          path="profile/edit"
          element={<RequireAccount what="gate.what.profile"><ProfileEdit /></RequireAccount>}
        />
        <Route path="users/:id" element={<UserProfile />} />
        <Route path="settings" element={<RequireAccount what="gate.what.settings"><Settings /></RequireAccount>} />
        {/* A settings page of its own (pages/Settings.tsx), and parental controls' pages under theirs; reports and standing below are separate pages too. */}
        <Route path="settings/:page/*" element={<RequireAccount what="gate.what.settings"><Settings /></RequireAccount>} />
        <Route path="settings/reports" element={<RequireAccount what="gate.what.settings"><MyReports /></RequireAccount>} />
        <Route path="settings/standing" element={<RequireAccount what="gate.what.settings"><AccountStanding /></RequireAccount>} />
        {/* An address in the app that leads nowhere keeps the app around it, and its way back goes to the app. */}
        <Route path="*" element={<NotFound home="/app" />} />
      </Route>
    </Routes>
  );
}

/**
 * Language is outermost, above auth, so even auth's own messages (a refused login) can be translated. I18nProvider reads
 * only the device and browser; `AccountLocale` applies the account's choice once there is one.
 */
export function App(): React.JSX.Element {
  return <AppTree Router={CarriedRouter} />;
}

/** The app inside the router it is given: the browser's own, or a fixed address when a page is rendered ahead (prerender/). */
export function AppTree({ Router }: { Router: (props: { children: React.ReactNode }) => React.JSX.Element }): React.JSX.Element {
  return (
    <I18nProvider>
    <AuthProvider>
      {/* Inside both: it reads the signed-in account and sets the language. */}
      <AccountLocale />
      {/* A road built before the account existed, sealed onto it once there is one. */}
      <RoadDraftApplier />
      <RealtimeProvider>
      <Router>
        {/* Outside everything: where Hevalo is not offered, only the legal pages open (region/). */}
        <RegionGate>
        <ProfileModalProvider>
        {/* Inside the router: it reads the URL to know which chat is open. */}
        <MessagesProvider>
        {/* Warnings, gifts and badges, wherever the member is. */}
        <ForMembers>
          <MemberNotices />
        </ForMembers>
        {/* Hevalo's and Xezo's reaction lines, captioned wherever they are said. */}
        <Voices />
        {/* Outermost: while Hevalo is offline nothing below can load, a suspension's reasons included. */}
        <MaintenanceGate>
        <SuspensionGate>
        {/* A supervised teen's limits, beaten once a minute; while their parent has Hevalo resting, its pause screen stands in for the app. */}
        <SupervisionProvider>
        <PauseGate>
        {/* The social column's data and game invites, held once for every shell, so moving between a lesson and the app keeps the bar's counts. */}
        <RailProvider>
        {/* Limits as soon as the server says so, and agreeing again after the Terms or Privacy Policy changed. */}
        <ForMembers>
          <MemberChecks />
        </ForMembers>
        <PlayProvider>
        <DrawnRoutes />
        </PlayProvider>
        </RailProvider>
        </PauseGate>
        </SupervisionProvider>
        </SuspensionGate>
        </MaintenanceGate>
        </MessagesProvider>
        </ProfileModalProvider>
        </RegionGate>
      </Router>
      </RealtimeProvider>
    </AuthProvider>
    </I18nProvider>
  );
}
