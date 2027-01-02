import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { AccessibilityInfo, Image, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  GARDEN_KINDS,
  GARDEN_MOST,
  GARDEN_THEME_KINDS,
  GARDEN_WATER_MOST,
  GARDEN_WEEK_DAYS,
  GOOD_FROM,
  LANDING_ORDER,
  askDeed,
  cartDeed,
  askFor,
  askShown,
  buildNow,
  buildTap,
  cardPictureOf,
  gardenAsSeen,
  gardenGoals,
  gardenNextStep,
  gardenStepPlace,
  gardenStepThing,
  gardenTap,
  grownPictureOf,
  hasUnlocked,
  isCircleWork,
  isGardenGood,
  isOpen,
  landingSquare,
  likeHow,
  onShelf,
  ownedOf,
  squareNextTo,
  lookNumber,
  stageOf,
  themeZerPrice,
  tileAt,
  visitorSpots,
  visitorsOn,
  wantHow,
  wantPictureOf,
  zerForGems,
  zerPriceOf,
  type GardenAnswer,
  type GardenAsk,
  type GardenAskDeed,
  type GardenAsking,
  type GardenBuild,
  type GardenGood,
  type GardenKey,
  type GardenLevel,
  type GardenPay,
  type GardenPostcard,
  type GardenPictureName,
  type GardenMeadowSpot,
  type GardenStep,
  type GardenThemeKey,
  type GardenThingLevel,
  type GardenThingView,
  type GardenUnlock,
  type GardenVisitorKey,
  type GardenWant,
  type GiftFlower,
  type VisitedGarden,
  type WaitingVisitor,
} from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { generateRequestId } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { formatNumber, sideBySide } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useFootRoom } from '../navigation/footRoom';
import { useScreenBottomInset, useTabBarInset, useTabBarRoom } from '../navigation/tabBarLayout';
import { TabHeader } from '../navigation/TopBar';
import { deriveAsyncState } from '../net/asyncState';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { useOfflineLine } from '../net/saysOffline';
import { useIsOnline } from '../net/useNetworkStatus';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { HeaderButton } from '../navigation/HeaderButton';
import { useGroundUnderBar } from '../navigation/barLook';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import type { MadeCard } from '../roj/sending';
import { ShareCardSheet, useCardsOpen } from '../share/ShareCard';
import { Sheet } from '../stories/ui';
import { ClayButton, GradientBackground } from '../theme/glass';
import type { IconName } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fitted, fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { usePageWidth } from '../theme/pageWidth';
import { SheetSlot } from '../theme/SheetSlot';
import { useBox } from '../theme/useBox';
import type { Point } from './arc';
import { AnimalCard } from './AnimalCard';
import { AskCard, AsButton, BuildCard } from './AskCard';
import { CartCard } from './CartCard';
import { askerHead, wantPoint } from './AskBubble';
import { useGarden, type GardenAction, type GardenResult } from './api';
import { NOTHING_STAGED, batchesOf, changeOf, costOf, squareKey, stageSquare, stagedFloor, type FloorTool, type Staged } from './floor';
import { GardenCameBy } from './GardenCameBy';
import { GardenGift } from './GardenGift';
import { GardenAlbum, type AlbumPage } from './GardenAlbum';
import { GoalsCard } from './GardenGoals';
import { GardenNewroz } from './GardenNewroz';
import { isLightInk, seenIn, skyInk, useGardenLight } from './light';
import { GardenLooks, lookName } from './GardenLooks';
import { GamesDoor, doorWide } from './GamesDoor';
import { GardenPassing, type Passing } from './GardenPassing';
import { GardenPurse, PURSE_TALL, type Flight, type Reward } from './GardenPurse';
import { GardenSays, SAYS_TALL, type GoButton } from './GardenSays';
import { GardenScene, SHOWER_MS, buildPoint, cartPoint, pictureOf, thingPoint, type MeadowPlace, type SceneThing } from './GardenScene';
import { Keeper } from './Keeper';
import { LandCard } from './LandCard';
import { useLastGarden } from './lastGarden';
import { useMoment } from './moment';
import { buildLabel, buildNamed, cardNamed, cartLabel, cartNamed, counted, gardenName, kindLabel, kindNamed, newOnDay, stageWords, tileName, visitorCame, visitorLabel, visitorNamed, wantLabel, wantNamed, wantsLine, withMeaning } from './names';
import { PathsTray } from './PathsTray';
import { PlaceTray } from './PlaceTray';
import { PostcardView } from './Postcard';
import { SeedShopSheet } from './SeedShop';
import { shortOf, stallOf, type SeedStall } from './stalls';
import { ThingDetail } from './ThingDetail';
import { arrivingVisitor, localDay, useGardenSeen } from './visits';
import { useWellFull } from './well';
import { GardenWays, WayArt, type GardenWay } from './GardenWays';
import { WaitingGarden } from './WaitingGarden';
import { FLOATS, World, WorldFoot, useWorldRoom } from './World';
import { useGardenDay } from './useGardenDay';
import { useSteady } from '../theme/useSteady';

/** A phone this short has its hill close under the header. */
const SHORT_SCREEN = 640;
/** How long things that have just grown are marked to spring up, and how long drops fall and a sign bursts. */
const SPRING_MS = 900;
const RAIN_MS = 1100;
const BURST_MS = 700;
/** How long a thing let go over a free square takes to touch down there. */
const LAND_MS = 200;
/** A pick this soon after the last one sounds a note higher, up to the fifth. */
const PICK_RUN_MS = 2500;
const PICK_NOTES = 5;
/** How many gems fly to the purse from a pick, fewest and most, and how many drops from a fetch. */
const GEMS_FLYING = { least: 3, most: 5 } as const;
const DROPS_FLYING = 3;
/** How long something handed to Hevalo is on its way, how long its tick is seen before the stone leaves, and how long that takes; and how long he is glad. */
const GIVE_MS = 420;
const TICKED_MS = 260;
const STONE_MS = 520;
const GLAD_MS = 2400;
const PASS_SIZE = 44;
const STONE_SIZE = 26;
const NOBODY_CAME: readonly GardenVisitorKey[] = [];
/** Nothing held back in the purse: every chip shows what is held. */
const NOTHING_HELD: Record<Reward, number | null> = { gem: null, water: null };

/** How long a line about what happened stays before the next step takes its place: a while, and longer the more there is to read. */
const NOTE_MS = 4000;
const NOTE_MS_A_LETTER = 70;
/** The count on a corner button, small enough for its badge. */
const BADGE_FIT = 0.7;
/** How tall a tab's header is under the status bar with the purse in it, until it is measured. */
const HEADER_TALL = 56 + PURSE_TALL;
/** How tall a tray is before it is measured, so the hill sets off the right way. */
const TRAY_GUESS = 200;

const NONE: ReadonlySet<string> = new Set();

/**
 * Something on its way onto the hill, at the square it is shown on: chosen in the seed shop and paid for only as it is
 * set down, or one of the learner's own out of the shed.
 */
interface Coming {
  /** the learner's own thing, or null for one still to be paid */
  id: string | null;
  kind: GardenKey;
  pay: GardenPay;
  u: number;
  v: number;
  /** offered beside one just set down, for a row of them */
  again?: boolean;
}
/** What a thing still to be paid is called in the picture until the garden gives it an id. */
const UNPAID = 'coming';

/** Where a thing was before it changed places: a square, or the shed. */
interface Was {
  id: string;
  u: number | null;
  v: number | null;
}

/** Says a line to a screen reader as it appears: Android reads a live region by itself, iOS is told. */
function announce(line: string): void {
  if (Platform.OS !== 'android') AccessibilityInfo.announceForAccessibility?.(line);
}
const NO_SIGNS: ReadonlyMap<string, 'gem' | 'gift'> = new Map();

/** The steps with a line of their own; what is done for Hevalo is said as he asks for it. */
type PlainStep = Exclude<GardenStep, 'give' | 'make'>;

/** The line under the garden saying the one thing worth doing next, or that nothing waits. */
const STEP_WORDS: Record<PlainStep, TranslationKey> = {
  gift: 'garden.step.gift',
  pick: 'garden.step.pick',
  pour: 'garden.step.pour',
  fetch: 'garden.step.fetch',
  land: 'garden.step.land',
  plant: 'garden.step.plant',
  raise: 'garden.step.raise',
  save: 'garden.step.save',
  unpack: 'garden.step.unpack',
  load: 'garden.step.load',
  bake: 'garden.step.bake',
  wait: 'garden.step.done',
  learn: 'garden.step.done',
};

/** Refusals that are part of the garden's rules rather than failures, said calmly in the garden's own words. */
const CALM: Partial<Record<string, TranslationKey>> = {
  GARDEN_GROWING: 'garden.raise.growing',
  GARDEN_AT_TOP: 'garden.raise.top',
  GARDEN_KEEPSAKE: 'garden.raise.keepsake',
  GARDEN_ENOUGH: 'garden.shop.enough',
  GARDEN_GEMS_ONLY: 'garden.shop.gemsOnly',
  GARDEN_NO_GIFT: 'garden.gift.gone',
  GARDEN_NOTHING_ELSE: 'garden.ask.only',
  GARDEN_SHELF_FULL: 'garden.build.full',
};

/** What each place below the garden is, said to screen readers: who keeps it and what it opens. */
const PLACE_WORDS: Record<GardenMeadowSpot, TranslationKey> = {
  hut: 'garden.place.hut',
  market: 'garden.place.market',
  orchard: 'garden.place.orchard',
  fire: 'garden.place.fire',
};

type Standing = GardenThingView & { u: number; v: number };

/** What is shown while something is on its way to him or a place is set to work: the garden's asks as they then stand, and the deed it is, which the line and the button keep until it is done. */
interface Handing {
  asking: GardenAsking;
  deed: GardenAskDeed | null;
  /** the step the line keeps while the village's cart is loaded */
  step?: GardenStep;
}

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** A tap's request key, kept so a retry of that same tap, after the network dropped it, is not paid twice. */
interface Attempt {
  /** what the tap asked for, so a different ask gets a key of its own */
  ask: string;
  requestId: string;
}

/** The animals on the hill and where each stands: the one being met comes in, and one that was touched answers. */
function useAnimals(garden: (VisitedGarden & { level: GardenLevel }) | null, kinds: readonly GardenVisitorKey[], guest: GardenVisitorKey | null, touches: Partial<Record<GardenVisitorKey, number>>) {
  return useMemo(
    () => (garden ? visitorSpots(kinds, garden).map((a) => ({ ...a, arriving: a.kind === guest, touched: touches[a.kind] })) : []),
    [garden, kinds, guest, touches],
  );
}

/**
 * What the garden has him do next, and the ask it is for. It reads the well as it stands this second, so "fetch" follows the
 * moment it fills; what is on its way into his hand (`handing`) counts before the rest.
 */
function useStep(garden: GardenAnswer['garden'] | null, things: GardenThingView[], filled: boolean, handing: Handing | null) {
  const asking = handing?.asking ?? garden?.asking ?? null;
  const live = useMemo(
    () => (garden ? { ...garden, asking: asking ?? undefined, things, well: garden.well ? { ...garden.well, readyIn: filled ? 0 : garden.well.readyIn } : null } : null),
    [garden, asking, things, filled],
  );
  const doing = handing?.deed ?? null;
  const step = doing ? doing.do : (handing?.step ?? (live ? gardenNextStep(live) : 'learn'));
  const deed = doing ?? (live ? askDeed(live) : null);
  /** What he stands with: the ask something is on its way for, else the one something can be done for, else the oldest. */
  const asked = (doing ? asking?.waiting.find((a) => a.n === doing.ask.n) : null) ?? (live ? askShown(live) : null);
  return { live, asking, doing, step, deed, asked };
}

/**
 * The learner's garden on its hill above the clouds, filling the page from the sky to the tab bar; nothing on it
 * scrolls. The name and the purse stand on the sky, and over the clouds one line (`GardenSays`) with one green button
 * that always does the next right thing: fetches the well, pours the water, picks what is ready, opens the shop or
 * starts a lesson. What is wanted now and then (seeds, paths, looks, the animals met, showing it to friends) is folded
 * into the spade beside the name (`GardenWays`). Everything else is a tap away in the picture: a tap picks what is
 * ready and fetches a full well, its gems or drops flying to the purse; anything else opens what it is and how far it
 * has come, with moving, the shed and its finer looks. Xezo's hut keeps the shed and shows how much is in it,
 * Hamo's stall is the seed shop, and the old apple tree, like Hevalo's head beside the line, opens what he asks for, the
 * goals and the next ring of land, which opens for gems once enough drops are poured. What he would like shows in a
 * bubble over him: handed over, it flies to him, and every ask answered lays a stone of the clay oven and then the mill.
 *
 * Water is fetched from the well, which then rests a while. Lessons wake the garden for the day and earn the gems. Harvest kinds, once grown, gather a few gems on each day the learner
 * learns; decorations make the hill beautiful, and trees bear a crop now and then. Something bought or taken out of the
 * shed is shown on a good square first, and a tap on any other sets it down there; every change of place can be taken
 * back. Paths are laid tile by tile and tried out on the hill before they are paid for. A beautiful garden brings
 * visiting animals (once each, then one a day), friends who came by wait under the purse, and rain greets a learner
 * back after a week without fetching. The seed shop sells kinds and potions for gems, and to adults the rare trees,
 * decorations and paths for Zêr. `seeds` opens the seed shop at once (the Shop's garden row, the first chest), then
 * `onSeedsShown` is called so it opens once. The garden is a tab; `onExit` makes it a page with a way back, as on a
 * child's profile.
 */
export function GardenScreen({ onExit, seeds = false, onSeedsShown }: { onExit?: () => void; seeds?: boolean; onSeedsShown?: () => void }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { user, client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const width = usePageWidth();
  const short = useWindowDimensions().height < SHORT_SCREEN;
  const number = useCallback((n: number) => formatNumber(n, locale), [locale]);
  const { answer, at, error, missing, load, act, arrange } = useGarden();
  const last = useLastGarden(user?.id ?? null, answer?.garden ?? null);
  const theme = answer?.garden.theme ?? last?.theme ?? 'default';
  const light = useGardenLight(theme);
  const seen = useGardenSeen(user?.id ?? null);
  const [selected, setSelected] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [coming, setComing] = useState<Coming | null>(null);
  const [undo, setUndo] = useState<readonly Was[]>([]);
  /** Hamo's stall, open on the shelf chosen last or on the one it was opened for. */
  const [shop, setShop] = useState<SeedStall | 'any' | null>(seeds ? 'any' : null);
  /** The garden as it stands, being shown to friends. */
  const [showing, setShowing] = useState<MadeCard | null>(null);
  const [showUp, setShowUp] = useState(false);
  const cardsOpen = useCardsOpen();
  const seedsShown = useEffectEvent(() => onSeedsShown?.());
  useEffect(() => {
    if (!seeds) return;
    setShop('any');
    seedsShown();
  }, [seeds]);
  const inTab = onExit === undefined;
  const insets = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const tabRoom = useTabBarRoom();
  const pageInset = useScreenBottomInset(spacing.sm);
  const focused = useIsFocused();
  const online = useIsOnline();
  const [shed, setShed] = useState(false);
  /** The album, by the page it opens on. */
  const [album, setAlbum] = useState<AlbumPage | null>(null);
  /** The postcard being looked at as it arrives. */
  const [postcard, setPostcard] = useState<GardenPostcard | null>(null);
  const [looks, setLooks] = useState(false);
  const [orchard, setOrchard] = useState(false);
  /** the sheet of the animal still to come */
  const [awaiting, setAwaiting] = useState(false);
  const [newroz, setNewroz] = useState(false);
  const [gift, setGift] = useState(false);
  /** The gift flower just planted, which the next bucket goes to, as the line said when it landed. */
  const [toWater, setToWater] = useState<string | null>(null);
  const [callers, setCallers] = useState(false);
  const [tilesPay, setTilesPay] = useState<GardenPay>('gewher');
  const [busy, setBusy] = useState<string | null>(null);
  // The newest visit read, so the card stays away until a friend comes by again, even as the garden is read anew.
  // How far friends' visits were read here: everyone's under '', and those of one friend visited back under theirs.
  const [cameRead, setCameRead] = useState<Readonly<Record<string, string>>>({});
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useOfflineLine(failed);
  // A word about the thing whose sheet is open, said in the sheet, where the eye is.
  const [said, setSaid] = useState<{ id: string; text: string } | null>(null);
  const [revealed, setRevealed] = useState<{ id: string; n: number }>({ id: '', n: 0 });
  const [grew, springUp] = useMoment(SPRING_MS, NONE, reduce);
  const [rain, rainOn] = useMoment(RAIN_MS, NONE, reduce);
  const [shower, showerOn] = useMoment(SHOWER_MS, false, reduce);
  const [picked, burst] = useMoment(BURST_MS, NO_SIGNS, reduce);
  // While a thing is carried nothing else over the hill is in the finger's way.
  const [carrying, setCarrying] = useState(false);
  // Laying paths: the tool in hand, and the squares changed but not yet laid.
  const [paths, setPaths] = useState(false);
  const [tool, setTool] = useState<FloorTool>('gravel');
  const [staged, setStaged] = useState<Staged>(NOTHING_STAGED);
  const stagedNow = useBox<Staged>(NOTHING_STAGED);
  // The animal greeted on this visit, until the screen is left; who stands on the hill today; and how often each was touched.
  const [guest, setGuest] = useState<GardenVisitorKey | null>(null);
  const [stay, setStay] = useState<{ day: string; kinds: readonly GardenVisitorKey[] }>({ day: '', kinds: [] });
  const [touches, setTouches] = useState<Partial<Record<GardenVisitorKey, number>>>({});
  // Rewards flying to the purse, and the numbers their chips keep showing until they land.
  const [flights, setFlights] = useState<Flight[]>([]);
  const [held, setHeld] = useState(NOTHING_HELD);
  const flightKey = useBox(0);
  // One thing on its way over the hill, to Hevalo or from him to what his stones build, and what is shown meanwhile.
  const [passing, setPassing] = useState<Passing | null>(null);
  const passed = useBox<(() => void) | null>(null);
  const [handing, setHanding] = useState<Handing | null>(null);
  const hands = useBox(false);
  const [glad, gladden] = useMoment(GLAD_MS, false, false);
  /** The oven or the mill whose sheet is open, and what is done once the sheet that asks for it has gone. */
  const [building, setBuilding] = useState<GardenBuild | null>(null);
  const [carting, setCarting] = useState(false);
  const afterSheet = useBox<(() => void) | null>(null);
  const welcomed = useBox(new Set<string>());
  const flying = useBox(new Set<string>());
  const attempts = useBox(new Map<string, Attempt>());
  /** When the last thing was picked by itself, and how high its note was. */
  const picks = useBox({ at: 0, step: 0 });
  const placing = moving !== null || coming !== null;
  const full = Math.min(width, layout.page);
  // What stands over the sky and over the clouds, and the tray that takes the place of the latter: the hill lies between.
  const [header, setHeader] = useState(insets.top + HEADER_TALL);
  const [tray, setTray] = useState(TRAY_GUESS);
  const [purseWide, setPurseWide] = useState(0);
  /** How far down the page the name and the purse reach, and where the purse begins. */
  const head = inTab ? header : spacing.sm + PURSE_TALL;
  const purseTop = head - PURSE_TALL - (inTab ? spacing.sm : 0);
  const foot = inTab ? tabRoom + spacing.sm : pageInset;
  const room = useWorldRoom({
    level: answer?.garden.level ?? last?.level ?? 1,
    head,
    foot: foot + SAYS_TALL + spacing.sm,
    tray: paths || placing ? tray : null,
  });
  // What floats over the page stands above the tray, whose buttons are being used.
  useFootRoom(paths || placing ? tray - (inTab ? tabRoom : 0) : 0);

  // Keepsakes that arrived when the garden was opened, or read again after a lesson, are each said once.
  useEffect(() => {
    if (!answer) return;
    const came = answer.garden.things.filter((x) => answer.arrived.includes(x.id) && !welcomed.get().has(x.id));
    if (came.length === 0) return;
    for (const x of came) welcomed.get().add(x.id);
    setNote(t('garden.keepsake.arrived', { name: came.map((x) => kindNamed(t, x.kind).name).join(', ') }));
  }, [answer, t, welcomed]);

  // Zêr waits for the end of the first week of learning, as the looks do.
  const sent = answer?.garden ?? null;
  const garden = useMemo(() => (sent ? { ...sent, zerBuys: sent.zerBuys && hasUnlocked(sent.days, 'week') } : null), [sent]);
  const opened = (what: GardenUnlock): boolean => hasUnlocked(garden?.days, what);
  const visiting = opened('visitors');
  const well = garden?.well ?? null;
  const filled = useWellFull(well?.readyIn ?? null, at);
  // The well fills while the page is open: it shows full the moment its wait runs out, without asking the server.
  const things = useMemo(() => (garden?.things ?? []).map((x) => (well && x.id === well.id && x.ready !== filled ? { ...x, ready: filled } : x)), [garden, well, filled]);
  const standing = useMemo(() => things.filter((x): x is Standing => x.u !== null && x.v !== null), [things]);
  const stored = useMemo(() => things.filter((x) => x.u === null), [things]);
  // With every open square taken there is nowhere to set a thing down, so the shed and the move say so instead of waiting.
  const roomless = useMemo(
    () => garden !== null && !LANDING_ORDER.some(([u, v]) => isOpen(u, v, garden.level) && !standing.some((x) => x.u === u && x.v === v)),
    [garden, standing],
  );
  const noRoom = garden?.next ? t('garden.move.full') : t('garden.move.fullAll');
  // Something may have taken the square suggested meanwhile, as a keepsake does; another is suggested then.
  const waiting = useMemo(() => {
    if (!coming || !garden) return null;
    const own = coming.id === null ? null : things.find((x) => x.id === coming.id);
    if (own === undefined) return null;
    const taken = busy === null && standing.some((x) => x.u === coming.u && x.v === coming.v);
    const spot = taken ? landingSquare({ level: garden.level, things: garden.things }, coming.kind) : ([coming.u, coming.v] as const);
    if (!spot) return null;
    const [u, v] = spot;
    return own ? { ...own, u, v } : { id: UNPAID, kind: coming.kind, u, v, stage: stageOf({ kind: coming.kind, growth: 0 }), ready: false, level: 1 };
  }, [coming, garden, things, standing, busy]);
  // What it costs each way it may be paid; one more of the same beside the last is offered for gems alone.
  const unpaid = coming?.id === null ? coming : null;
  const waysToPay: GardenPay[] = unpaid === null ? [] : GARDEN_KINDS[unpaid.kind].currency === 'zer' ? ['zer'] : garden?.zerBuys && !unpaid.again && zerPriceOf(unpaid.kind) !== null ? ['gewher', 'zer'] : ['gewher'];
  const prices = unpaid
    ? waysToPay.map((pay) => {
        const amount = number(priceIn(unpaid.kind, pay));
        return { pay, amount, label: t(pay === 'zer' ? 'garden.zer' : 'garden.gems', { count: amount }) };
      })
    : [];
  const lacks = unpaid && garden ? Math.max(0, priceIn(unpaid.kind, unpaid.pay) - (unpaid.pay === 'zer' ? garden.zer : garden.gewher)) : 0;
  const owes = lacks > 0 && unpaid ? t(unpaid.pay === 'zer' ? 'garden.shop.shortZer' : 'gems.short', { count: number(lacks) }) : null;
  const thing = selected ? (things.find((x) => x.id === selected) ?? null) : null;
  const goals = useMemo(() => (garden ? gardenGoals(garden) : null), [garden]);

  // Rain that greeted the learner back after a week away is shown once on their day: a shower over the hill, a soft
  // sound and a line; under Reduce Motion the line and the sound alone.
  const drops = garden?.rain ?? 0;
  const { loaded: seenLoaded, seen: seenNow, markRain, markMet, markTold } = seen;
  useEffect(() => {
    if (!seenLoaded || drops <= 0) return;
    const day = localDay();
    if (seenNow.rain === day) return;
    markRain(day);
    showerOn(true);
    playSound('garden-rain');
    const line = t('garden.rain', { count: number(drops) });
    setNote((was) => (was ? `${line} ${was}` : line));
    announce(line);
  }, [seenLoaded, seenNow.rain, drops, markRain, showerOn, t, number]);

  // What today's learning day brought is said once on this phone; the gift card says the first day's itself, and the
  // last day's is told after the lesson, so a garden that had everything before the week was counted is told nothing.
  const days = garden?.woke ? (garden.days ?? 0) : 0;
  useEffect(() => {
    if (!seenLoaded || days < 2 || days >= GARDEN_WEEK_DAYS || days <= (seenNow.told ?? 0)) return;
    markTold(days);
    const line = newOnDay(t, days, number).join(' ');
    // Not every day brings something.
    if (!line) return;
    setNote((was) => (was ? `${was} ${line}` : line));
    announce(line);
  }, [seenLoaded, seenNow.told, days, markTold, t, number]);

  // An animal that came with a lesson is greeted once on this phone, the first time the garden is opened after it;
  // animals come from the visitors' day of the first week.
  const animalsCame = garden && seenLoaded && visiting ? (garden.visitors ?? NOBODY_CAME) : NOBODY_CAME;
  const arriving = animalsCame.length > 0 ? arrivingVisitor(animalsCame, seenNow.met) : null;
  useEffect(() => {
    if (!arriving || guest || !focused) return;
    setGuest(arriving.kind);
    markMet(arriving.greeted);
    // An arrival is heard, never felt: buzzes answer only what the learner did (feedback/haptics.ts).
    playSound('garden-visitor');
    const line = visitorCame(t, arriving.kind);
    // A keepsake said on opening keeps its line; the visitor is said after it.
    setNote((was) => (was ? `${was} ${line}` : line));
    announce(line);
  }, [arriving, guest, focused, markMet, t]);
  useFocusEffect(useCallback(() => () => setGuest(null), []));

  /** Says what an answer did: what grew, what came ready, what was picked. */
  const tell = useCallback(
    (res: GardenAnswer, extra: string[] = []) => {
      const byId = new Map(res.garden.things.map((x) => [x.id, x]));
      const lines = [...extra];
      /** One thing by its name; several by how many they are, so the line stays short however much was watered. */
      const say = (ids: string[], one: TranslationKey, many: TranslationKey): void => {
        const its = ids.flatMap((id) => byId.get(id) ?? []);
        if (its.length === 1) lines.push(t(one, { name: kindNamed(t, its[0]!.kind).name }));
        else if (its.length > 1) lines.push(t(many, { count: number(its.length) }));
      };
      say(res.grew.map((g) => g.id), 'garden.grew', 'garden.grew.many');
      say(res.ready, 'garden.readyNow', 'garden.readyNow.many');
      setNote(lines.length > 0 ? lines.join(' ') : null);
      const sprang = [...res.grew.map((g) => g.id), ...res.ready];
      if (sprang.length > 0) springUp(new Set(sprang));
      if (res.grew.length > 0) {
        haptic('celebrate');
        playSound('tree-grow');
      }
      return lines;
    },
    [springUp, t, number],
  );

  /**
   * Runs an action once at a time for each key, so a second tap while the first is on its way does nothing. A refusal
   * that is one of the garden's rules is said calmly, with no buzz; anything else is felt and said as a failure.
   */
  const run = useCallback(
    async (key: string, action: GardenAction, body?: Record<string, unknown>, calm?: (code: string) => string | null): Promise<GardenResult | null> => {
      if (flying.get().has(key)) return null;
      flying.get().add(key);
      setBusy(key);
      setFailed(null);
      // A word left from the last answer would read as this one's.
      setSaid(null);
      const res = await act(action, body);
      flying.get().delete(key);
      setBusy(null);
      if (!res.ok) {
        const known = res.code ? (calm?.(res.code) ?? (CALM[res.code] ? t(CALM[res.code]!) : null)) : null;
        if (known) playSound('tree-refuse');
        else haptic('error');
        setFailed(known ?? res.error);
      }
      return res;
    },
    [act, t, flying],
  );

  /**
   * The request key for a tap: new for every tap, except a retry of the same ask after the last one never got an
   * answer, which reuses its key so the server pays it once.
   */
  const attemptFor = (slot: string, ask: string): string => {
    const was = attempts.get().get(slot);
    if (was && was.ask === ask) return was.requestId;
    const requestId = generateRequestId();
    attempts.get().set(slot, { ask, requestId });
    return requestId;
  };
  /** Keeps a tap's key for a retry only when its answer was lost on the way; otherwise the next tap is a new one. */
  const settle = (slot: string, res: GardenResult | null): void => {
    // No result means the tap was dropped while the first was on its way; that one settles its own key.
    if (!res || (!res.ok && res.offline)) return;
    attempts.get().delete(slot);
  };

  /** Keeps a chip at what it shows while a reward for it may be on its way; under Reduce Motion it never waits. */
  const hold = (kind: Reward, now: number): void => {
    if (!reduce) setHeld((h) => ({ ...h, [kind]: h[kind] ?? now }));
  };
  const release = (kind: Reward): void => setHeld((h) => (h[kind] === null ? h : { ...h, [kind]: null }));
  /** A point of the scene as a point of the page. */
  const onPage = (p: Point | null): Point | null => p && { x: p.x + room.left, y: p.y + room.top };
  /** Sends a few rewards flying to their chip, which counts them once they land. */
  const flyFrom = (kind: Reward, from: Point | null, count: number): void => {
    if (!from || reduce) return release(kind);
    flightKey.set(flightKey.get() + 1);
    const key = flightKey.get();
    setFlights((f) => [...f, { key, kind, count, from }]);
  };
  const fly = (kind: Reward, id: string, count: number): void => flyFrom(kind, garden && onPage(thingPoint(garden.level, room.side, standing, id)), count);
  /** Sends one thing over the hill and answers once it has landed; under Reduce Motion it is there at once. */
  const pass = (picture: GardenPictureName, from: Point | null, to: Point | null, size: number, ms: number): Promise<void> =>
    !from || !to || reduce
      ? Promise.resolve()
      : new Promise((done) => {
          flightKey.set(flightKey.get() + 1);
          passed.set(done);
          setPassing({ key: flightKey.get(), picture, from, to, size, ms });
        });
  const passedOver = (): void => {
    setPassing(null);
    passed.get()?.();
    passed.set(null);
  };
  const landed = (flight: Flight): void => {
    setFlights((f) => f.filter((x) => x.key !== flight.key));
    release(flight.kind);
  };

  const pour = async (id?: string): Promise<void> => {
    if (!garden) return;
    haptic('tap');
    playSound('tree-water');
    rainOn(new Set(id ? [id] : standing.filter((x) => x.toward !== null).map((x) => x.id)));
    const res = await run(id ? `water:${id}` : 'water', 'water', id ? { id, count: garden.water } : { count: garden.water });
    if (!res?.ok) return;
    const lines = tell(res.answer, res.answer.poured > 0 ? [t('garden.poured', { count: number(res.answer.poured) })] : []);
    if (id && lines.length > 0) setSaid({ id, text: lines.join(' ') });
  };

  /**
   * Fetches the full well's water, heard, felt and flying to the purse as the finger lands; the purse counts it once the
   * server has said so. One key serves every retry while an answer is lost, so a fetch is counted once.
   */
  const fetchWell = async (): Promise<void> => {
    if (!garden || !well || flying.get().has('fetch')) return;
    const slot = 'fetch';
    const requestId = attemptFor(slot, well.id);
    if (garden.water < GARDEN_WATER_MOST) {
      hold('water', garden.water);
      haptic('correct');
      playSound('tree-water');
      springUp(new Set([well.id]));
      fly('water', well.id, DROPS_FLYING);
    }
    const calm = (code: string): string | null => {
      if (code === 'GARDEN_WELL_RESTING') return t('garden.well.resting');
      if (code === 'GARDEN_WATER_FULL') return t('garden.well.store');
      return null;
    };
    const res = await run(slot, 'fetch', { requestId }, calm);
    settle(slot, res);
    if (!res) return;
    if (!res.ok) {
      release('water');
      // The server read the wait differently: the well is shown again as it stands.
      if (res.code === 'GARDEN_WELL_RESTING') void load();
      return;
    }
    const line = t('garden.well.fetched', { count: number(res.answer.water) });
    setNote(line);
    // Fetched from its sheet, the line is said there too, where the eye is.
    if (selected === well.id) setSaid({ id: well.id, text: line });
    announce(line);
  };

  /**
   * Picks the one thing `id` names, or everything that stands ready. The signs go as the finger presses, and come back if
   * the server says no; the gems fly once it has said how many they are.
   */
  const pick = async (id?: string): Promise<void> => {
    if (!garden) return;
    const its = standing.filter((x) => x.ready && x.kind !== 'well' && (id === undefined || x.id === id));
    if (its.length === 0) return;
    const taken = new Set(its.map((x) => x.id));
    const before = garden.things;
    // What pays gems keeps the gems shown until those picked have flown to the purse.
    if (its.some((x) => x.pays > 0)) hold('gem', garden.gewher);
    haptic('correct');
    // One after another climbs a note each, which a whole garden picked at once has no need of.
    if (its.length > 1) playSound('reward');
    else {
      const last = picks.get();
      const step = Date.now() - last.at < PICK_RUN_MS ? Math.min(PICK_NOTES - 1, last.step + 1) : 0;
      picks.set({ at: Date.now(), step });
      playSound('garden-pick', step);
    }
    burst(new Map(its.map((x) => [x.id, x.pays > 0 ? 'gem' : 'gift'])));
    arrange(before.map((x) => (taken.has(x.id) ? { ...x, ready: false, pays: 0, full: false } : x)));
    const res = await run(id ? `harvest:${id}` : 'harvest', 'harvest', id ? { id } : {});
    if (!res?.ok) {
      release('gem');
      arrange(before);
      return;
    }
    const got = res.answer;
    const paying = got.picked ? got.picked.filter((x) => x.gewher > 0) : got.gewher > 0 ? [{ id: its[0]!.id, gewher: got.gewher }] : [];
    if (paying.length === 0) release('gem');
    // A few gems in all, however much was picked: several from one thing, or one from each of the first.
    const each = Math.max(1, Math.floor(GEMS_FLYING.most / Math.max(1, paying.length)));
    for (const x of paying.slice(0, GEMS_FLYING.most)) fly('gem', x.id, paying.length === 1 ? Math.min(each, Math.max(GEMS_FLYING.least, x.gewher)) : each);
    // What was paid reads as one short sentence, so a gift or a word about tomorrow follows it cleanly.
    const amounts: string[] = [];
    if (got.gewher > 0) amounts.push(t(got.gewher === 1 ? 'garden.harvested.one' : 'garden.harvested', { count: number(got.gewher) }));
    if (got.zer > 0) amounts.push(t('garden.harvested.zer', { count: number(got.zer) }));
    const paid = amounts.length > 0 ? [`${sideBySide(amounts, locale)}.`] : [];
    const gifts = got.picked ? got.picked.flatMap((x) => x.gift ?? []) : got.bagGift ? [got.bagGift] : [];
    if (gifts.length > 0) paid.push(t('garden.harvested.gift', { name: counted(gifts.map((x) => x.name), number) }));
    if (got.cropLater && amounts.length === 0) paid.push(t('garden.cropLater'));
    const lines = tell(got, paid.length > 0 ? paid : [t('garden.picked')]);
    if (id === undefined) return;
    setSaid({ id, text: lines.join(' ') });
    if (!got.garden.things.some((x) => x.id === id)) setSelected(null);
  };

  /** Where something asked for leaves from: the plant that bears it, or the oven or the mill that made it. */
  const pointOf = (want: GardenWant): Point | null => {
    if (!garden) return null;
    const place = isGardenGood(want) ? GOOD_FROM[want] : null;
    return onPage(
      place
        ? buildPoint(garden.level, room.side, garden.asking?.stones ?? 0, place)
        : thingPoint(garden.level, room.side, standing, standing.find((x) => x.kind === want && x.stage === 2)?.id ?? ''),
    );
  };

  /** The question as the line and the card say it, Hevalo's or an animal's, with what it means under it for a reader of another language. */
  const asks = (key: 'garden.ask.have' | 'garden.ask.also', wants: readonly GardenWant[], who?: GardenVisitorKey): string => {
    const { name: called, meaning: means } = wantNamed(t, wants[0]!);
    const line = t(key, { name: called });
    return means ? `${line}\n${wantsLine(t, wants.slice(0, 1), who)}` : line;
  };

  const stir = (kind: GardenVisitorKey): void => setTouches((was) => ({ ...was, [kind]: (was[kind] ?? 0) + 1 }));
  const animals = useAnimals(garden, stay.kinds, guest, touches);

  /**
   * Hands Hevalo one thing he asks for: it flies to his bubble and is ticked there; with the last one he is thanked for,
   * his gems fly to the purse and a stone flies to what is being built. What is shown changes only as each lands.
   */
  const give = async (ask: GardenAsk, want: GardenWant): Promise<void> => {
    if (!garden?.asking || hands.get()) return;
    hands.set(true);
    const { asking: was, level } = garden;
    const bubble = onPage(wantPoint(level, room.side, ask.wants.length, ask.wants.indexOf(want), askerHead(ask, animals)));
    const less = without(was, want);
    const does: GardenAskDeed = { do: 'give', ask, want };
    setHanding({ asking: less, deed: does });
    if (ask.given.length + 1 === ask.wants.length) hold('gem', garden.gewher);
    playSound('garden-lift');
    const [res] = await Promise.all([run('give', 'give', { ask: ask.n, want }), pass(wantPictureOf(want), pointOf(want), bubble, PASS_SIZE, GIVE_MS)]);
    const gave = res?.ok ? res.answer.gave : undefined;
    if (!res?.ok || !gave) {
      setHanding(null);
      release('gem');
      hands.set(false);
      // Handed over already, on another phone: the garden is read again as it stands.
      if (res && !res.ok && res.code === 'GARDEN_ASK_NOT_FOUND') {
        setFailed(null);
        void load();
      }
      return;
    }
    const given = [...ask.given, want];
    haptic('correct');
    if (ask.who) stir(ask.who);
    else gladden(true);
    if (!gave.done) {
      playSound('garden-pick', given.length - 1);
      setHanding(null);
      hands.set(false);
      const left = ask.wants.filter((w) => !given.includes(w));
      const line = asks('garden.ask.also', left, ask.who);
      setNote(line);
      announce(line);
      return;
    }
    setHanding({ asking: { ...less, waiting: less.waiting.map((a) => (a.n === ask.n ? { ...a, given } : a)) }, deed: does });
    playSound('reward');
    const thanks = withMeaning(t('garden.ask.thanks'), t('garden.ask.thanks.meaning'));
    setNote(thanks);
    announce(thanks);
    if (res.answer.gewher > 0) flyFrom('gem', bubble, GEMS_FLYING.least);
    else release('gem');
    if (gave.build) {
      if (!reduce) await pause(TICKED_MS);
      await pass('build-stone', bubble, onPage(buildPoint(level, room.side, was.stones, gave.build)), STONE_SIZE, STONE_MS);
      haptic('tap');
      playSound('garden-lay');
    }
    setHanding(null);
    hands.set(false);
    if (!gave.build || !gave.stands) return;
    haptic('celebrate');
    playSound('garden-look');
    const stands = t('garden.build.stands', { name: buildLabel(t, gave.build) });
    setNote(stands);
    announce(stands);
  };

  /** Lights the oven or sets the mill to work, seen at once; what it makes is ready with the next lesson. */
  const make = async (place: GardenBuild, good: GardenGood, ask: GardenAsk | null = null): Promise<void> => {
    if (!garden?.asking || hands.get()) return;
    hands.set(true);
    haptic('correct');
    playSound(place === 'oven' ? 'garden-oven' : 'garden-mill');
    const working = { ...garden.asking, making: { ...garden.asking.making, [place]: good } };
    setHanding({ asking: working, deed: ask && { do: 'make', ask, build: place, good } });
    const res = await run(`make:${place}`, 'make', { place });
    setHanding(null);
    hands.set(false);
    if (!res?.ok) return;
    const line = `${wantLabel(t, good)}\n${t('garden.ask.lesson')}`;
    setNote(line);
    announce(line);
  };
  /** Loaded or unpacked already, on another phone: the garden is read again as it stands. */
  const cartGone = (res: GardenResult | null): void => {
    if (!res || res.ok || (res.code !== 'GARDEN_CART_NOT_HERE' && res.code !== 'GARDEN_NOT_READY')) return;
    setFailed(null);
    void load();
  };
  const { live, asking, doing, step, deed, asked } = useStep(garden, things, filled, handing);

  /** Loads the village's cart with everything there is for it, one thing after the other; once it is full it drives off by itself. */
  const loadCart = async (): Promise<void> => {
    const does = live ? cartDeed(live) : null;
    const cart = garden?.asking?.cart;
    if (!garden?.asking || !cart || does?.do !== 'load' || hands.get()) return;
    hands.set(true);
    const sent = run('cart', 'cart/load', { cart: cart.n });
    let now: GardenAsking = garden.asking;
    playSound('garden-lift');
    for (const [i, want] of does.wants.entries()) {
      now = without(now, want);
      setHanding({ asking: now, deed: null, step: 'load' });
      const picture = wantPictureOf(want);
      await pass(picture, pointOf(want), onPage(cartPoint(garden.level, room.side, cart, picture)), PASS_SIZE, GIVE_MS);
      now = { ...now, cart: { ...cart, loaded: [...(now.cart?.loaded ?? []), want] } };
      setHanding({ asking: now, deed: null, step: 'load' });
      haptic('tap');
      playSound('garden-pick', i);
    }
    const res = await sent;
    setHanding(null);
    hands.set(false);
    if (!res?.ok) return cartGone(res);
    const line = t(res.answer.garden.asking?.cart?.at === 'away' ? 'garden.cart.off' : 'garden.cart.part');
    setNote(line);
    announce(line);
  };

  /** Opens what the cart brought back: its gems fly to the purse, and a keepsake stands in the garden. */
  const unpackCart = async (): Promise<void> => {
    const cart = garden?.asking?.cart;
    if (!garden || cart?.at !== 'back' || hands.get()) return;
    hands.set(true);
    const from = onPage(cartPoint(garden.level, room.side, cart, 'cart-bundle'));
    hold('gem', garden.gewher);
    haptic('correct');
    const res = await run('cart', 'cart/unpack', { cart: cart.n });
    hands.set(false);
    if (!res?.ok) {
      release('gem');
      return cartGone(res);
    }
    const { gewher, arrived } = res.answer;
    const came = res.answer.garden.things.filter((x) => arrived.includes(x.id));
    // Said here with the gems, so not a second time as it is seen to have arrived.
    for (const x of came) welcomed.get().add(x.id);
    playSound('reward');
    if (gewher > 0) flyFrom('gem', from, GEMS_FLYING.least);
    else release('gem');
    if (came.length > 0) {
      haptic('celebrate');
      springUp(new Set(arrived));
    }
    const lines = [
      ...(gewher > 0 ? [`${t('garden.harvested', { count: number(gewher) })}.`] : []),
      ...(came.length > 0 ? [t('garden.keepsake.arrived', { name: came.map((x) => kindNamed(t, x.kind).name).join(', ') })] : []),
    ];
    const line = lines.join(' ');
    setNote(line || null);
    if (line) announce(line);
  };

  /** Has Hevalo ask for something else, free and as often as liked. */
  const swap = async (ask: GardenAsk): Promise<void> => {
    const res = await run('swap', 'ask/swap', { ask: ask.n });
    if (!res?.ok) return;
    haptic('select');
    playSound('tree-touch');
  };

  /** Shows something on the square it would stand well on, with the whole hill to choose another from. */
  const bring = (id: string | null, kind: GardenKey, pay: GardenPay): boolean => {
    const spot = garden && landingSquare({ level: garden.level, things: garden.things }, kind);
    if (!spot) return false;
    setNote(null);
    setFailed(null);
    setComing({ id, kind, pay, u: spot[0], v: spot[1] });
    return true;
  };

  /** A kind chosen in the shop looks for its square, and is paid for only as it is set down there. */
  const choose = (kind: GardenKey, pay: GardenPay): void => {
    if (bring(null, kind, pay)) setShop(null);
  };

  /** Buys a kind with gems, or with Zêr where `pay` asks it and the kind may be paid that way, and sets it down `at` a square. */
  const buy = async (kind: GardenKey, pay: GardenPay, spot: { u: number; v: number }): Promise<void> => {
    const inZer = pay === 'zer' ? zerPriceOf(kind) : null;
    const slot = inZer !== null ? `buy:${kind}:zer` : `buy:${kind}`;
    const requestId = attemptFor(slot, kind);
    const short = (code: string): string | null => {
      if (code !== 'INSUFFICIENT_FUNDS' || inZer === null || !garden) return null;
      return t('garden.shop.shortZer', { count: number(Math.max(1, inZer - garden.zer)) });
    };
    const res = await run(slot, 'buy', { kind, requestId, ...(inZer !== null ? { pay } : {}), ...spot }, short);
    settle(slot, res);
    // An answer lost on the way leaves it waiting on its square, where the next tap asks again and is paid once.
    if (res && (res.ok || !res.offline)) setComing(null);
    if (!res?.ok) return;
    haptic('correct');
    playSound('tree-plant');
    const name = kindNamed(t, kind).name;
    const got = res.answer;
    // What comes in rows is offered once more on the square beside it, while there is room and the gems for it. Zêr can
    // be bought with money, so nothing paid in it is ever offered again by itself.
    const more = inZer === null && GARDEN_MOST[kind] > 1 && ownedOf(got.garden, kind) < GARDEN_MOST[kind] && got.garden.gewher >= GARDEN_KINDS[kind].price;
    const beside = more ? squareNextTo(got.garden, spot.u, spot.v) : null;
    if (beside) {
      setNote(null);
      setComing({ id: null, kind, pay, u: beside[0], v: beside[1], again: true });
      return;
    }
    setNote(got.placed && got.garden.things.find((x) => x.id === got.placed)?.u === null ? t('garden.shop.toShed', { name }) : t('garden.shop.bought', { name }));
  };

  /** Puts on a look the learner already has. */
  const wearLook = async (key: GardenThemeKey): Promise<void> => {
    const res = await run(`theme:${key}`, 'theme', { theme: key });
    if (!res?.ok) return;
    haptic('select');
    playSound('tree-touch');
    setLooks(false);
    setNote(t('garden.looks.on', { name: lookName(t, key) }));
  };

  /** Buys a look, which goes on at once; one bought again after its answer was lost keeps its key, so it is paid once. */
  const buyLook = async (key: GardenThemeKey, pay: GardenPay): Promise<void> => {
    if (!garden) return;
    const slot = pay === 'zer' ? `buyTheme:${key}:zer` : `buyTheme:${key}`;
    const requestId = attemptFor(slot, key);
    const price = pay === 'zer' ? (themeZerPrice(key) ?? 0) : GARDEN_THEME_KINDS[key].gewher;
    const short = (code: string): string | null => {
      if (code !== 'INSUFFICIENT_FUNDS') return null;
      const count = number(Math.max(1, price - (pay === 'zer' ? garden.zer : garden.gewher)));
      return pay === 'zer' ? t('garden.shop.shortZer', { count }) : t('garden.shop.short', { count });
    };
    const res = await run(slot, 'theme/buy', { theme: key, requestId, pay }, short);
    settle(slot, res);
    if (!res?.ok) return;
    haptic('celebrate');
    playSound('reward');
    setLooks(false);
    setNote(t('garden.looks.bought', { name: lookName(t, key) }));
  };

  /** Plants the gift flower chosen; it springs up where it lands, or goes to the shed when the hill has no room. */
  const plantGift = async (kind: GiftFlower): Promise<void> => {
    const res = await run(`gift:${kind}`, 'gift', { kind });
    // Already planted elsewhere: the garden is read again, so the card goes.
    if (res && !res.ok && res.code === 'GARDEN_NO_GIFT') void load();
    if (!res?.ok) return;
    haptic('celebrate');
    playSound('tree-plant');
    const name = kindNamed(t, kind).name;
    const got = res.answer;
    const landed = got.placed ? got.garden.things.find((x) => x.id === got.placed) : undefined;
    setGift(false);
    if (landed && landed.u !== null) {
      springUp(new Set([landed.id]));
      setToWater(landed.id);
    }
    const line = landed && landed.u === null ? t('garden.shop.toShed', { name }) : t('garden.gift.planted', { name });
    setNote(line);
    announce(line);
  };

  /** Gives a thing its next finer look for gems, shown off in its sheet with a sound and a stronger feel. */
  const raise = async (x: GardenThingView): Promise<void> => {
    if (!garden || !x.raise) return;
    const slot = `raise:${x.id}`;
    const requestId = attemptFor(slot, `${x.id}@${x.reached ?? x.level}`);
    const short = (code: string): string | null => (code === 'INSUFFICIENT_FUNDS' ? t('gems.short', { count: number(Math.max(1, (x.raise?.gewher ?? 0) - garden.gewher)) }) : null);
    const res = await run(slot, 'raise', { id: x.id, requestId }, short);
    settle(slot, res);
    if (!res?.ok) return;
    const now = res.answer.garden.things.find((y) => y.id === x.id);
    if (!now) return;
    const { look, of } = lookNumber(x.kind, now.reached ?? now.level);
    const line = t('garden.look.new', { name: kindNamed(t, x.kind).name, look: number(look), looks: number(of) });
    haptic('celebrate');
    playSound('garden-look');
    setRevealed((r) => ({ id: x.id, n: r.n + 1 }));
    setSaid({ id: x.id, text: line });
    announce(line);
  };

  /** Puts on a look a thing has already reached, at once, and back again should the server say no. */
  const wear = async (x: GardenThingView, level: GardenThingLevel): Promise<void> => {
    if (!garden) return;
    const before = garden.things;
    haptic('select');
    playSound('tree-touch');
    arrange(before.map((y) => (y.id === x.id ? { ...y, level, reached: y.reached ?? y.level } : y)));
    const res = await run(`wear:${x.id}`, 'wear', { id: x.id, level });
    if (!res?.ok) arrange(before);
  };

  /** Keeps where a thing was, so that its change of place can be taken back while the page is open. */
  const remember = (was: Was): void => setUndo((all) => [...all, { id: was.id, u: was.u, v: was.v }]);

  /** A thing carried to a free square, or back to the shed: shown there at once, and put back if the server says no. */
  const dropTo = async (id: string, u: number | null, v: number | null, back = false): Promise<void> => {
    if (!garden) return;
    const before = garden.things;
    const was = before.find((x) => x.id === id);
    if (!was) return;
    arrange(before.map((x) => (x.id === id ? { ...x, u, v } : x)));
    // Heard and felt as it touches down, a moment after it is let go, or at once where nothing glides.
    setTimeout(
      () => {
        haptic('tap');
        playSound('tree-plant');
      },
      reduce ? 0 : LAND_MS,
    );
    setNote(null);
    const res = await run(`move:${id}`, 'move', { id, u, v });
    if (!res?.ok) arrange(before);
    else if (!back) remember(was);
  };

  /** A square chosen for what is being moved, or for what is on its way in, which is paid for only now. */
  const placeAt = (u: number, v: number): void => {
    if (moving) {
      const was = things.find((x) => x.id === moving);
      setMoving(null);
      if (was && (was.u !== u || was.v !== v)) void dropTo(moving, u, v);
      return;
    }
    if (!coming || busy !== null) return;
    if (coming.id !== null) {
      // Another of the same from the shed comes to the square beside it, so a row is set down without going back there.
      const next = things.find((x) => x.u === null && x.kind === coming.kind && x.id !== coming.id);
      const beside = next && garden ? squareNextTo({ level: garden.level, things: things.map((x) => (x.id === coming.id ? { ...x, u, v } : x)) }, u, v) : null;
      setComing(next && beside ? { ...coming, id: next.id, u: beside[0], v: beside[1], again: true } : null);
      void dropTo(coming.id, u, v);
      return;
    }
    setComing({ ...coming, u, v });
    // What the purse does not cover yet only changes its square; the tray says how much is missing.
    if (owes === null) void buy(coming.kind, coming.pay, { u, v });
  };
  const startMoving = (id: string): void => {
    setSelected(null);
    setNote(null);
    setFailed(null);
    setMoving(id);
  };
  const leavePlacing = (): void => {
    setMoving(null);
    setComing(null);
    setFailed(null);
  };

  /** A thing carried or chosen for a square something else stands on: it stays, and says why, softly. */
  const refuse = (id: string, u: number, v: number): void => {
    const mover = id === UNPAID ? coming : things.find((x) => x.id === id);
    const other = things.find((x) => x.u === u && x.v === v && x.id !== id);
    playSound('tree-refuse');
    if (!mover || !other) return;
    const why = t('garden.move.refused', { name: kindNamed(t, mover.kind).name, other: kindNamed(t, other.kind).name });
    setNote(why);
    announce(why);
  };
  const takeBack = (): void => {
    const last = undo.at(-1);
    if (!last) return;
    setUndo((all) => all.slice(0, -1));
    if (last.u !== null && last.v !== null && standing.some((x) => x.u === last.u && x.v === last.v)) refuse(last.id, last.u, last.v);
    else void dropTo(last.id, last.u, last.v, true);
  };
  useFocusEffect(useCallback(() => () => setUndo((was) => (was.length > 0 ? [] : was)), []));

  const toShed = async (x: GardenThingView): Promise<void> => {
    const res = await run(`move:${x.id}`, 'move', { id: x.id, u: null, v: null });
    if (!res?.ok) return;
    remember(x);
    setSelected(null);
    setNote(t('garden.shed.put', { name: kindNamed(t, x.kind).name }));
  };

  const openLand = async (): Promise<void> => {
    const res = await run('open', 'open');
    if (!res?.ok) return;
    haptic('celebrate');
    playSound('tree-plant');
    // The hill itself shows what opened.
    setOrchard(false);
    setNote(t('garden.land.opened'));
  };

  /** Changes the floor under a square with the tool in hand, tried out on the hill until it is laid. */
  const paint = (u: number, v: number, tap: boolean): void => {
    if (!garden) return;
    const next = stageSquare(stagedNow.get(), garden.tiles, u, v, tool, tap);
    if (!next) return;
    setFailed(null);
    stagedNow.set(next);
    setStaged(next);
    const key = squareKey(u, v);
    const now = next.has(key) ? next.get(key)! : (tileAt(garden.tiles, u, v)?.kind ?? null);
    haptic('tap');
    playSound(now === null ? 'garden-lift' : 'garden-lay');
  };
  const putBack = (): void => {
    stagedNow.set(NOTHING_STAGED);
    setStaged(NOTHING_STAGED);
  };
  const startPaths = (): void => {
    putBack();
    setFailed(null);
    setNote(null);
    setPaths(true);
  };
  const endPaths = (): void => {
    putBack();
    setFailed(null);
    setPaths(false);
  };

  /**
   * Lays the paths tried out: in as many requests as the server takes, the tiles taken up first, paid in gems or, for an
   * adult who chooses it, in Zêr.
   */
  const layPaths = async (pay: GardenPay = 'gewher'): Promise<void> => {
    if (!garden || staged.size === 0) return;
    setTilesPay(pay);
    const change = changeOf(staged);
    const lays = change.lay.length > 0;
    const cost = costOf(garden.tiles, garden.tileStock, garden.level, staged) ?? 0;
    const batches = batchesOf(change);
    let last: GardenAnswer | null = null;
    for (const [i, batch] of batches.entries()) {
      const slot = `tiles:${i}`;
      const requestId = attemptFor(slot, `${pay}:${JSON.stringify(batch)}`);
      const short = (code: string): string | null => {
        if (code !== 'INSUFFICIENT_FUNDS') return null;
        if (pay === 'zer') return t('garden.shop.shortZer', { count: number(Math.max(1, zerForGems(cost) - garden.zer)) });
        return t('gems.short', { count: number(Math.max(1, cost - garden.gewher)) });
      };
      const res = await run('tiles', 'tiles', { requestId, lay: batch.lay, lift: batch.lift, ...(pay === 'zer' ? { pay } : {}) }, short);
      settle(slot, res);
      if (!res?.ok) {
        // What was laid before the refusal is laid; the rest stays tried out on the hill.
        if (last) {
          const tiles = last.garden.tiles;
          const left = new Map([...stagedNow.get()].filter(([key, kind]) => {
            const [u, v] = key.split(',').map(Number) as [number, number];
            return (tileAt(tiles, u, v)?.kind ?? null) !== kind;
          }));
          stagedNow.set(left);
          setStaged(left);
        }
        return;
      }
      last = res.answer;
    }
    haptic('correct');
    playSound(lays ? 'garden-lay' : 'garden-lift');
    endPaths();
    const done = lays ? t('garden.paths.laid') : t('garden.paths.lifted');
    setNote(done);
    announce(done);
  };

  const mail = garden?.cards?.waiting ?? null;
  /** The postcard in the pigeon's bill, shown at once. One the server never heard was opened stays with the pigeon, which then waits on. */
  const openMail = (): void => {
    if (!mail) return;
    haptic('select');
    playSound('garden-visitor');
    setFailed(null);
    setSelected(null);
    setPostcard(mail);
    void act('card', { card: mail }).then((res) => {
      // Opened already on another phone: the garden is read again, and the card is in its album.
      if (!res.ok && res.code === 'GARDEN_NO_CARD') load();
    });
  };

  /**
   * A place on the meadow tapped: the hut opens the shed, the stall the seed shop, the apple tree what Hevalo asks for
   * and the Newroz fire the festival. The oven and the mill hand over what he asks for or are set to work at once; the
   * village's cart is unpacked, or shows what the village would like.
   */
  const visit = (place: MeadowPlace): void => {
    if (place === 'mail') return openMail();
    if (place === 'cart' && garden?.asking?.cart?.at === 'back') return void unpackCart();
    if (place === 'oven' || place === 'mill') {
      const does = live ? buildTap(live, place) : null;
      if (does?.do === 'give') return void give(does.ask, does.want);
      if (does?.do === 'make') return void make(place, does.good);
    }
    haptic('select');
    playSound('tree-touch');
    setFailed(null);
    setSelected(null);
    if (place === 'hut') setShed(true);
    else if (place === 'market') setShop('any');
    else if (place === 'fire') setNewroz(true);
    else if (place === 'cart') setCarting(true);
    else if (place !== 'orchard') setBuilding(place);
    else setOrchard(true);
  };

  const came = (garden?.visits ?? []).filter((v) => v.at > (cameRead[''] ?? '') && v.at > (cameRead[v.id] ?? ''));
  /** Puts friends' visits away, one friend's or everyone's, and tells the server; a failure only shows them again next time. */
  const readVisits = (from = ''): void => {
    const newest = came.find((v) => !from || v.id === from);
    if (newest) setCameRead((was) => ({ ...was, [from]: newest.at }));
    void client.post('/me/garden/visits/seen', from ? { from } : undefined);
  };
  /** An animal touched: the one still to come shows what it likes, the one that asks its card, and any other moves and says its name. */
  const meet = (kind: GardenVisitorKey): void => {
    if (asked?.who === kind) return visit('orchard');
    haptic('select');
    playSound('tree-touch');
    if (!animalsCame.includes(kind)) {
      setFailed(null);
      setSelected(null);
      setAwaiting(true);
      return;
    }
    stir(kind);
    const { name: called, meaning: means } = visitorNamed(t, kind);
    const line = withMeaning(called, means);
    setNote(line);
    announce(line);
  };

  const label = (x: SceneThing): string => {
    const view = things.find((y) => y.id === x.id);
    const state = view ? stageWords(t, view) : null;
    return [x.id ? kindLabel(t, x.kind) : '', state].filter(Boolean).join(', ');
  };
  /** What the tray under the hill speaks of: the thing on its way in, or the one being moved. */
  const mover = moving ? things.find((x) => x.id === moving) : null;
  const placed = waiting ? { ...waiting, unpaid: coming?.id === null } : mover ? { ...mover, unpaid: false } : null;
  const floor = useMemo(() => (garden ? stagedFloor(garden.tiles, staged) : []), [garden, staged]);
  const cost = garden ? costOf(garden.tiles, garden.tileStock, garden.level, staged) : 0;
  const woke = garden?.woke !== false;
  // Who stands on the hill keeps standing there for the day: the newly come and the one that asks join them, in the place of the last.
  const today = useGardenDay();
  const standsBy = visitorsOn(animalsCame, today, stay.day === today ? stay.kinds : []);
  const joining = [guest, asked?.who].filter((k): k is GardenVisitorKey => !!k && animalsCame.includes(k) && !standsBy.includes(k));
  const onHill = joining.length > 0 ? visitorsOn(animalsCame, today, [...joining, ...standsBy]) : standsBy;
  if (stay.day !== today || onHill.join() !== stay.kinds.join()) setStay({ day: today, kinds: onHill });
  /** The one still to come, once animals come at all. */
  const toCome = visiting ? (goals?.visitor ?? null) : null;
  const thenDo = (): void => {
    const then = afterSheet.get();
    afterSheet.set(null);
    then?.();
  };
  // The thing the next step is done on is pointed at in the picture, while no sheet covers it.
  const target = live ? (step === 'pour' && live.things.some((x) => x.id === toWater && x.u !== null && x.toward !== null && !x.ready) ? toWater : gardenStepThing(live, step, !opened('pourAll'))) : null;
  const sheetOpen = (thing !== null && !placing && !paths) || shop !== null || shed || album !== null || orchard || looks || newroz || gift || callers || showUp || building !== null || carting || awaiting || postcard !== null;

  // What happened, or went wrong, is said for a while; then the line is the next step's again. What went wrong stays
  // as long as a sheet or a tray shows it, which is where it is put right.
  useEffect(() => {
    if (note === null) return;
    const timer = setTimeout(() => setNote(null), NOTE_MS + note.length * NOTE_MS_A_LETTER);
    return () => clearTimeout(timer);
  }, [note]);
  const lingers = failed !== null && !sheetOpen && !placing && !paths;
  useEffect(() => {
    if (!lingers) return;
    const timer = setTimeout(() => setFailed(null), 2 * NOTE_MS);
    return () => clearTimeout(timer);
  }, [lingers, failed]);
  // While the well fills or gems are saved, as when nothing else waits, a lesson is the way on: the day's first one is
  // the green button, and once it is done nothing is pressed for any more and Hevalo rests.
  const leads = leadsToLesson(step);
  /** A postcard is opened before the rest: it is one tap, and the pigeon waits with it. */
  const brings = mail !== null && step !== 'gift' && !doing;
  const rests = woke && leads && !brings;
  /** The gems held and the gems the next land asks, for the line that says to save them. */
  const saved = { have: number(garden?.gewher ?? 0), need: number(garden?.next?.price ?? 0) };
  const learn = (): void => navigation.navigate('NextLesson');

  // The garden is called by its owner's name, in Kurdish in every language; what that means is read out with the picture.
  const { name, meaning } = gardenName(t);

  // The line under the hill: what went wrong, what just happened, or what is worth doing next. Until a lesson has woken
  // it today, a garden with nothing else to do says that one will.
  const stepLine = brings
    ? t('garden.card.came')
    : step === 'give' || step === 'make'
      ? asks('garden.ask.have', deed?.do === 'give' ? [deed.want] : wantsOpen(deed?.ask ?? null), deed?.ask.who)
      : t(stepKey(step, !opened('pourAll')), saved);
  const says =
    failed !== null
      ? { words: failed, testID: 'garden-failed', wrong: true }
      : note !== null
        ? { words: note, testID: 'garden-note' }
        : !woke && leads && !brings
          ? { words: t('garden.woke'), testID: 'garden-woke' }
          : { words: stepLine, testID: brings ? 'garden-step-card' : `garden-step-${step}` };

  /** The green button beside it: the next step itself, done with one press. */
  const goes = (icon: IconName, label: string, onPress: () => void, slot?: string): GoButton => ({ icon, label, onPress, busy: slot !== undefined && busy === slot, testID: 'garden-go' });
  const toLesson = (): GoButton => ({ icon: 'book-fill', label: t('garden.step.learnGo'), onPress: learn, testID: 'garden-learn' });
  /** The oven or the mill set to work, as a button. */
  const works = (build: GardenBuild, good: GardenGood, ask: GardenAsk | null = null): GoButton =>
    goes(build === 'oven' ? 'flame-fill' : 'grains-fill', t(build === 'oven' ? 'garden.ask.oven' : 'garden.ask.mill'), () => void make(build, good, ask));
  /** What is done for Hevalo, as a button: the thing handed to him, or the place set to work for it. */
  const forHim = (does: GardenAskDeed): GoButton =>
    does.do === 'give'
      ? goes('hand-heart-fill', t('garden.ask.give'), () => void give(does.ask, does.want))
      : works(does.build, does.good, does.ask);
  /** The village's cart, as a button: what it brought opened, what there is loaded, or a place set to work for it. */
  const forCart = (): GoButton | null => {
    // What is on its way into the cart lies ready no more, and the button stays what was pressed.
    const does = handing?.step === 'load' ? ({ do: 'load' } as const) : live ? cartDeed(live) : null;
    if (does?.do === 'make') return works(does.build, does.good);
    return does && (does.do === 'unpack' ? goes('gift-fill', t('garden.cart.unpack'), () => void unpackCart(), 'cart') : goes('load-fill', t('garden.cart.load'), () => void loadCart(), 'cart'));
  };

  /** Opens what a thing is and how far it has come. */
  const open = (id: string): void => {
    haptic('select');
    playSound('tree-touch');
    setFailed(null);
    setSelected(id);
  };
  const stepButton = (): GoButton => {
    if (deed && (step === 'give' || step === 'make')) return forHim(deed);
    if (step === 'unpack' || step === 'load' || step === 'bake') return forCart() ?? toLesson();
    if (step === 'gift') return goes('gift-fill', t('garden.gift.title'), () => setGift(true));
    if (step === 'fetch') return goes('drop-fill', t('garden.well.fetch'), () => void fetchWell(), 'fetch');
    if (step === 'plant') return goes('cart', t('garden.shop'), () => setShop('any'));
    if (step === 'land') return goes('mountains', t('garden.land.title'), () => setOrchard(true));
    if (step === 'pick') return goes('basket-fill', t('garden.pickAll'), () => void pick(), 'harvest');
    if (step === 'pour' && !target) return goes('drop-fill', t('garden.pour'), () => void pour(), 'water');
    if (target) {
      const its = kindNamed(t, things.find((x) => x.id === target)?.kind ?? 'well').name;
      if (step === 'pour') return goes('drop-fill', `${t('garden.waterThis')}: ${its}`, () => void pour(target), `water:${target}`);
      if (step === 'raise') return goes('move-up', its, () => open(target));
    }
    return toLesson();
  };
  const goButton = (): GoButton => (brings ? goes('mail', t('garden.card.open'), openMail) : stepButton());
  /** The water something asked for still grows with, when there is some; else a lesson, which brings everything on. */
  const waterFor = (wants: readonly GardenWant[], given: GardenWant[]): GoButton => {
    const thirsty = live !== null && wants.some((want) => wantHow(live, { given }, want) === 'grow');
    return thirsty && (step === 'pour' || step === 'fetch') ? stepButton() : toLesson();
  };
  /** A sheet's button: the sheet goes first, and then what it leads to is done. */
  const afterwards = (does: GoButton, close: () => void): GoButton => ({
    ...does,
    onPress: () => {
      afterSheet.set(does.onPress);
      close();
    },
  });
  /** The same from Hevalo's sheet, which goes first: what can be done for the ask it shows, the water a plant he asks for waits for, or a lesson; without an ask, the next step. */
  const fromSheet = (): GoButton => {
    const does = deed && deed.ask.n === asked?.n ? forHim(deed) : !asked ? goButton() : waterFor(asked.wants, asked.given);
    return afterwards(does, () => setOrchard(false));
  };

  /** The way to what the animal still to come likes, one missing thing at a time; a lesson once it has it all, for that is what brings it. */
  const forAnimal = ({ likes }: WaitingVisitor): GoButton => {
    const like = likes.find((l) => !l.there)?.like;
    if (!like || !garden || !live) return toLesson();
    const how = likeHow(live, like);
    if (how.how === 'grow') {
      const its = things.find((x) => x.id === how.id);
      if (garden.water > 0 && its) return goes('drop-fill', `${t('garden.waterThis')}: ${kindNamed(t, its.kind).name}`, () => void pour(its.id));
      return filled ? goes('drop-fill', t('garden.well.fetch'), () => void fetchWell()) : toLesson();
    }
    if (how.how === 'shed') return goes('package', t('garden.shed.title'), () => setShed(true));
    if (how.how === 'build') return deed ? forHim(deed) : toLesson();
    if (like === 'flower') return goes('cart', t('garden.shop'), () => setShop('flowers'));
    if (like === 'mill' || like === 'wheat' || !onShelf(like, garden.days)) return toLesson();
    const price = GARDEN_KINDS[like].price;
    if (shortOf(like, garden) > 0 || roomless) return goes('cart', t('garden.shop'), () => setShop(stallOf(like)));
    return goes('cart', t('garden.shop.buyNamedGems', { name: kindNamed(t, like).name, price: number(price) }), () => choose(like, 'gewher'));
  };

  // What the spade holds, each as the first week opens it.
  const ways: GardenWay[] = [{ key: 'shop', label: t('garden.shop'), art: <WayArt picture="tulips" />, onPress: () => setShop('any'), testID: 'garden-open-shop' }];
  if (opened('paths')) ways.push({ key: 'paths', label: t('garden.paths'), art: <WayArt picture="tile-steppingStones" />, onPress: startPaths, testID: 'garden-open-paths' });
  if (opened('week')) ways.push({ key: 'looks', label: t('garden.looks'), art: <WayArt picture="way-looks" />, onPress: () => setLooks(true), testID: 'garden-open-looks' });
  if (visiting) ways.push({ key: 'album', label: t('garden.album'), art: <WayArt picture="album-hoopoe" />, onPress: () => setAlbum(garden?.cards?.kept.length ? 'cards' : 'animals'), testID: 'garden-open-album' });
  if (garden && cardsOpen) {
    ways.push({
      key: 'share',
      label: t('share.title'),
      art: <WayArt picture="way-share" />,
      onPress: () => {
        setShowing({ card: { of: 'garden', unit: 0, title: null, garden: gardenAsSeen(garden) } });
        setShowUp(true);
      },
      testID: 'garden-share',
    });
  }
  const more = garden && !placing && !paths ? <GardenWays ways={ways} /> : undefined;

  /** What his next stones build. */
  const next = asking ? buildNow(asking.stones) : null;
  const land = garden ? (
    <LandCard next={garden.next} gems={garden.gewher} glows={step === 'land'} busy={busy === 'open'} number={number} onOpen={() => void openLand()} />
  ) : null;

  const sky = seenIn(GARDEN_THEME_KINDS[theme].sky, light);
  // While the garden is read it stands there as it last looked, and stays so without a connection; one that cannot be
  // read has a plain page.
  const state = answer || missing ? 'ready' : deriveAsyncState({ loading: !error, online, error, t }).kind;
  const known = Boolean(last) && state === 'offline' && !online;
  const world = !missing && (state === 'ready' || state === 'loading' || known);
  const ink = world ? skyInk(sky) : undefined;
  // The bar lies over the clouds at the garden's foot.
  useGroundUnderBar(inTab ? 'Garden' : null, !world ? null : isLightInk(skyInk(seenIn(GARDEN_THEME_KINDS[theme].clouds, light))) ? 'dark' : 'light');
  const title = [meaning, t('garden.scene')].filter(Boolean).join('. ');
  // The round buttons go on under the header's, as far apart; where the purse reaches that far they wait below it.
  const beside = purseWide + 2 * layout.gutter + (inTab ? doorWide(short) + spacing.lg : MIN_TOUCH_TARGET + spacing.sm) <= full;
  const corner = beside ? (inTab ? insets.top + spacing.xs + MIN_TOUCH_TARGET : 0) + spacing.sm : head + spacing.sm;
  // Plain sky behind the name; the purse has a plate of its own.
  const shade = inTab ? purseTop : 0;
  const remembered = <WaitingGarden garden={last} label={title} room={room} light={light} shade={shade} />;

  // What a touch of the garden does, and its picture, made here and not where the page is laid out: both stay the same
  // while only something round them changes, so nothing in the garden is drawn again for it.
  const aside = paths || placing;
  const onVisitor = useSteady(meet);
  const onThing = useSteady((id: string) => {
    // One tap does the obvious thing: what is ready is picked and a full well fetched, at once.
    const view = things.find((x) => x.id === id);
    const does = live && view ? gardenTap(live, view) : 'open';
    const asking = live && view && does === 'give' ? askFor(live, view.kind) : null;
    if (asking) void give(asking, view!.kind as GardenWant);
    else if (does === 'pick') void pick(id);
    else if (does === 'fetch') void fetchWell();
    else open(id);
  });
  const onCarry = useSteady((id: string | null) => {
    setCarrying(id !== null);
    if (id) playSound('tree-touch');
  });
  const onDrop = useSteady((id: string, u: number, v: number) => void dropTo(id, u, v));
  const onRefuse = useSteady(refuse);
  const onDropClosed = useSteady(() => {
    playSound('tree-refuse');
    const why = t('garden.move.closed');
    setNote(why);
    announce(why);
  });
  const onSquare = useSteady(placeAt);
  const onMove = useSteady(startMoving);
  const onPaint = useSteady(paint);
  const onPaintClosed = useSteady(() => {
    haptic('wrong');
    setFailed(t('garden.paths.closed'));
  });
  const onPlace = useSteady(visit);
  const onAsk = useSteady(() => visit('orchard'));
  const scene =
    garden && goals ? (
      <GardenScene
        level={garden.level}
        theme={theme}
        things={standing}
        tiles={floor}
        width={room.side}
        beyond={room.beyond}
        label={title}
        selected={selected}
        grew={grew}
        rain={rain}
        shower={shower}
        visitors={animals}
        awaited={toCome}
        onVisitor={aside ? undefined : onVisitor}
        visitorLabel={(kind) => (kind === toCome?.kind ? t('garden.goals.visitor', { name: visitorLabel(t, kind) }) : visitorLabel(t, kind))}
        onThing={aside ? undefined : onThing}
        onCarry={onCarry}
        onDrop={aside || !opened('move') ? undefined : onDrop}
        onRefuse={onRefuse}
        onDropClosed={onDropClosed}
        onSquare={placing && !paths ? onSquare : undefined}
        moving={moving}
        waiting={waiting}
        onMove={opened('move') && !placing ? onMove : undefined}
        moveLabel={t('garden.move')}
        thingLabel={label}
        squareLabel={(u, v) => {
          const there = standing.find((x) => x.u === u && x.v === v && x.id !== moving);
          return there ? t('garden.move.taken', { name: kindNamed(t, there.kind).name }) : t('garden.move.here', { row: number(v + 1), column: number(u + 1) });
        }}
        onPaint={paths ? onPaint : undefined}
        onPaintClosed={onPaintClosed}
        paintLabel={(u, v) => {
          const kind = tileAt(floor, u, v)?.kind;
          return t('garden.paths.square', { row: number(v + 1), column: number(u + 1), tile: kind ? tileName(t, kind) : t('garden.paths.grass') });
        }}
        onPlace={aside ? undefined : onPlace}
        placeLabel={(place) => {
          if (place === 'oven' || place === 'mill') return buildLabel(t, place);
          if (place === 'mail') return t('garden.card.open');
          if (place === 'cart') return asking?.cart?.at === 'back' ? `${cartLabel(t)}. ${t('garden.cart.unpack')}` : cartLabel(t);
          return place === 'hut' && stored.length > 0 ? `${t(PLACE_WORDS.hut)}. ${t('garden.shed', { count: number(stored.length) })}` : t(PLACE_WORDS[place]);
        }}
        inHut={stored.length > 0 ? number(stored.length) : null}
        fire={garden.festival?.stage ?? null}
        asking={asking}
        ask={asked}
        onAsk={aside ? undefined : onAsk}
        askLabel={asked ? wantsLine(t, wantsOpen(asked), asked.who) : ''}
        // The pigeon waits while the card is looked at and leaves as it is put away.
        mail={mail !== null || postcard !== null}
        light={light}
        pointAt={placing || paths || sheetOpen || handing || brings ? null : target}
        pointAtPlace={placing || paths || sheetOpen || handing || !live ? null : brings ? 'mail' : gardenStepPlace(live, step)}
        critters
        quiet={sheetOpen || placing || paths || busy !== null}
      />
    ) : null;

  return (
    <GradientBackground>
      {onExit ? <ScreenHeader title={name} onBack={onExit} right={more} /> : null}
      {inTab && focused && ink ? <StatusBar style={isLightInk(ink) ? 'light' : 'dark'} animated /> : null}
      <View style={styles.fill}>
        {onExit ? null : (
          <View pointerEvents="box-none" style={styles.header} onLayout={(e) => setHeader(e.nativeEvent.layout.height)}>
            <TabHeader title={name} action={more} ink={ink} under={PURSE_TALL} search={false} />
          </View>
        )}
        <AsyncBoundary
          loading={!answer && !error && !missing}
          error={!answer ? error : null}
          onRetry={load}
          skeleton={remembered}
          known={known ? remembered : undefined}
        >
          {() =>
            missing ? (
              <Text style={[styles.line, styles.padded, { color: colors.textSecondary }]}>{t('garden.soon')}</Text>
            ) : !garden || !goals ? null : (
              <World
                room={room}
                theme={theme}
                light={light}
                shade={shade}
                // While a square is chosen, the scrub gesture leaves that, as Cancel does, rather than the page.
                onEscape={placing ? leavePlacing : paths ? endPaths : undefined}
                scene={scene}
              >
                {/* On the sky, where what is picked and fetched flies into it. */}
                <GardenPurse
                  water={garden.water}
                  gems={garden.gewher}
                  zer={garden.zerBuys ? garden.zer : null}
                  held={held}
                  number={number}
                  flights={flights}
                  onLanded={landed}
                  onWide={setPurseWide}
                  top={purseTop}
                />
                {passing ? <GardenPassing key={passing.key} passing={passing} onLanded={passedOver} /> : null}
                {placing || paths || carrying ? null : (
                  <View pointerEvents="box-none" style={[styles.corner, { top: corner }, dir.rtl ? styles.atLeft : styles.atRight]}>
                    {inTab ? <GamesDoor small={short} onOpen={(game) => navigation.navigate('Games', { game })} /> : null}
                    {came.length > 0 ? <CallersButton face={came[0]!.avatarUrl} count={number(came.length)} onPress={() => setCallers(true)} /> : null}
                    {undo.length > 0 ? <HeaderButton icon="undo" label={t('common.undo')} onPress={takeBack} testID="garden-undo" /> : null}
                  </View>
                )}

                {paths || placed ? (
                  <View style={[styles.tray, { backgroundColor: colors.surface }]} onLayout={(e) => setTray(e.nativeEvent.layout.height)}>
                    {paths && failed ? (
                      <Text style={[styles.line, styles.center, styles.refused, { color: colors.danger }]} accessibilityRole="alert" testID="garden-failed">
                        {failed}
                      </Text>
                    ) : null}
                    {paths ? (
                      <PathsTray
                        tool={tool}
                        onTool={setTool}
                        stock={garden.tileStock}
                        gems={garden.gewher}
                        zer={garden.zerBuys ? garden.zer : null}
                        changed={staged.size}
                        cost={cost}
                        lays={[...staged.values()].some((k) => k !== null)}
                        busy={busy === 'tiles'}
                        paying={tilesPay}
                        number={number}
                        onLay={(pay) => void layPaths(pay)}
                        onCancel={putBack}
                        onDone={endPaths}
                        foot={inTab ? tabInset : pageInset}
                      />
                    ) : null}
                    {placed ? (
                      <PlaceTray
                        picture={placed.unpaid ? grownPictureOf(placed.kind) : cardPictureOf(placed.kind, placed.stage, placed.ready, placed.level ?? 1)}
                        words={failed ?? note ?? owes ?? (roomless ? noRoom : coming?.again ? t('garden.place.another') : t('garden.move.hint', { name: kindNamed(t, placed.kind).name }))}
                        wrong={failed !== null}
                        prices={prices}
                        pay={coming?.pay}
                        onPay={(pay) => setComing((was) => was && { ...was, pay })}
                        owes={owes}
                        busy={placed.unpaid && busy !== null}
                        onPlace={waiting ? () => placeAt(waiting.u, waiting.v) : undefined}
                        onCancel={leavePlacing}
                        leave={coming?.again ? 'common.done' : 'common.cancel'}
                        foot={inTab ? tabInset : pageInset}
                      />
                    ) : null}
                  </View>
                ) : (
                  <WorldFoot bottom={foot} bar={inTab ? tabRoom : 0}>
                    <GardenSays
                      {...says}
                      go={rests ? null : goButton()}
                      aside={rests ? goButton() : null}
                      hevalo={{ label: t('garden.place.orchard'), onPress: () => visit('orchard'), rests: rests && step !== 'save', glad, animal: step === 'give' || step === 'make' ? deed?.ask.who : undefined }}
                    />
                  </WorldFoot>
                )}
              </World>
            )
          }
        </AsyncBoundary>
      </View>

      <SheetSlot>
        {thing && !placing && !paths && garden ? (
          <Sheet
            title={kindNamed(t, thing.kind).name}
            onClose={() => {
              setSelected(null);
              setSaid(null);
            }}
          >
            <ThingDetail
              key={thing.id}
              thing={thing}
              water={garden.water}
              gems={garden.gewher}
              busy={busy}
              number={number}
              bursts={picked.get(thing.id) ?? null}
              revealed={revealed.id === thing.id ? revealed.n : 0}
              builtWith={isCircleWork(thing.kind) ? garden.builtWith?.[thing.kind] : undefined}
              said={said?.id === thing.id ? said.text : null}
              failed={failed}
              filled={filled}
              wait={{ readyIn: well?.readyIn ?? null, at }}
              onFetch={() => void fetchWell()}
              onWater={() => void pour(thing.id)}
              onPick={() => void pick(thing.id)}
              onMove={opened('move') ? () => startMoving(thing.id) : undefined}
              onShed={opened('shed') ? () => void toShed(thing) : undefined}
              onRaise={() => void raise(thing)}
              onWear={(level) => void wear(thing, level)}
            />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {shed ? (
          <Sheet title={t('garden.shed.title')} onClose={() => setShed(false)}>
            <Keeper who="xezo">
              <Text style={[styles.line, dir.text, { color: colors.textSecondary }]} testID="garden-shed-says">
                {stored.length === 0 ? t('garden.shed.empty') : roomless ? noRoom : t('garden.shed.sub')}
              </Text>
            </Keeper>
            {alike(stored).map(({ thing: x, count }) => (
              <View key={x.id} style={[styles.shedRow, { flexDirection: dir.row, backgroundColor: colors.surface }]} testID={`garden-shed-${x.id}`}>
                <Image source={pictureOf(cardPictureOf(x.kind, x.stage, x.ready, x.level))} style={styles.shedPicture} resizeMode="contain" accessibilityIgnoresInvertColors />
                <Text style={[styles.line, styles.grow, dir.text, { color: colors.textPrimary }]}>{count > 1 ? `${kindLabel(t, x.kind)} × ${number(count)}` : kindLabel(t, x.kind)}</Text>
                <ClayButton
                  label={t('garden.place')}
                  size="compact"
                  variant="outline"
                  disabled={roomless}
                  whyDisabled={roomless ? noRoom : null}
                  onPress={() => {
                    setShed(false);
                    bring(x.id, x.kind, 'gewher');
                  }}
                />
              </View>
            ))}
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {shop && garden ? (
          <SeedShopSheet garden={garden} at={shop === 'any' ? null : shop} number={number} noRoom={roomless ? noRoom : null} onChoose={choose} onClose={() => setShop(null)} />
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {newroz && garden?.festival ? (
          <Sheet title={t('garden.newroz.title')} onClose={() => setNewroz(false)}>
            <GardenNewroz
              garden={garden}
              festival={garden.festival}
              number={number}
              onStall={() => {
                haptic('select');
                setNewroz(false);
                setShop('things');
              }}
            />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {gift && garden?.gift ? (
          <Sheet title={t('garden.gift.title')} onClose={() => setGift(false)}>
            <GardenGift busy={busy?.startsWith('gift:') ? (busy.slice(5) as GiftFlower) : null} failed={failed} onChoose={(kind) => void plantGift(kind)} />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {callers && came.length > 0 ? (
          // Closing it reads them all; going to one friend's garden reads that friend's visit alone.
          <Sheet
            title={t('garden.came.title')}
            onClose={() => {
              setCallers(false);
              readVisits();
            }}
          >
            <GardenCameBy
              visits={came}
              onVisit={(id) => {
                setCallers(false);
                readVisits(id);
                navigation.navigate('FriendGarden', { userId: id });
              }}
            />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot onGone={thenDo}>
        {awaiting && toCome ? (
          <Sheet title={visitorNamed(t, toCome.kind).name} onClose={() => setAwaiting(false)}>
            <AnimalCard waiting={toCome} things={things} asking={asking} number={number} go={afterwards(forAnimal(toCome), () => setAwaiting(false))} />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot onGone={thenDo}>
        {orchard && garden && goals ? (
          <Sheet title={asked?.who ? visitorNamed(t, asked.who).name : t('garden.orchard.title')} onClose={() => setOrchard(false)}>
            <View style={styles.orchard} testID="garden-orchard">
              {asked && asking ? (
                <AskCard ask={asked} asking={asking} things={things} go={fromSheet()} swapping={busy === 'swap'} number={number} onSwap={() => void swap(asked)} />
              ) : (
                <View style={styles.orchard}>
                  <Keeper who="hevalo">
                    <Text style={[styles.line, dir.text, { color: colors.textSecondary }]} testID="garden-hevalo-says">
                      {!woke && leads && !brings ? t('garden.woke') : stepLine}
                    </Text>
                  </Keeper>
                  {step === 'land' ? null : <AsButton go={fromSheet()} />}
                </View>
              )}
              {failed ? (
                <Text style={[styles.line, dir.text, { color: colors.danger }]} accessibilityRole="alert">
                  {failed}
                </Text>
              ) : null}
              {step === 'land' ? land : null}
              {asking && next && (asking.stones > 0 || asked) ? <BuildCard build={next} asking={asking} number={number} /> : null}
              {visiting ? (
                <GoalsCard
                  goals={goals}
                  number={number}
                  onAnimal={() => {
                    setOrchard(false);
                    setAwaiting(true);
                  }}
                  onAlbum={() => {
                    setOrchard(false);
                    setAlbum('animals');
                  }}
                />
              ) : null}
              {step === 'land' ? null : land}
            </View>
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {building && asking ? (
          <Sheet title={buildNamed(t, building).name} onClose={() => setBuilding(null)}>
            <BuildCard build={building} asking={asking} number={number} alone />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot onGone={thenDo}>
        {carting && asking?.cart ? (
          <Sheet title={cartNamed(t).name} onClose={() => setCarting(false)}>
            <CartCard cart={asking.cart} asking={asking} things={things} go={afterwards(forCart() ?? waterFor(asking.cart.wants, asking.cart.loaded), () => setCarting(false))} number={number} />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {looks && garden ? (
          <Sheet title={t('garden.looks.title')} onClose={() => setLooks(false)}>
            <GardenLooks
              garden={garden}
              things={standing}
              tiles={garden.tiles}
              width={full - layout.gutter * 2}
              busy={busy}
              failed={failed}
              number={number}
              onUse={(key) => void wearLook(key)}
              onBuy={(key, pay) => void buyLook(key, pay)}
            />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot onGone={thenDo}>
        {postcard ? (
          <Sheet title={cardNamed(t, postcard).name} onClose={() => setPostcard(null)}>
            <PostcardView card={postcard} go={afterwards(goes('image-fill', t('garden.album'), () => setAlbum('cards')), () => setPostcard(null))} />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {album && garden ? <GardenAlbum at={album} cards={garden.cards} came={animalsCame} things={garden.things} today={today} onClose={() => setAlbum(null)} /> : null}
      </SheetSlot>
      {showing ? <ShareCardSheet visible={showUp} card={showing} onClose={() => setShowUp(false)} /> : null}
    </GradientBackground>
  );
}

/** What waits in the shed, things that look the same together, each group shown by its first. */
function alike(stored: readonly GardenThingView[]): Array<{ thing: GardenThingView; count: number }> {
  const groups = new Map<string, { thing: GardenThingView; count: number }>();
  for (const thing of stored) {
    const looks = `${thing.kind}:${cardPictureOf(thing.kind, thing.stage, thing.ready, thing.level)}`;
    const group = groups.get(looks);
    if (group) group.count += 1;
    else groups.set(looks, { thing, count: 1 });
  }
  return [...groups.values()];
}

/** What a kind costs, paid as asked: the rare trees cost Zêr alone. */
const priceIn = (kind: GardenKey, pay: GardenPay): number => (pay === 'zer' ? (zerPriceOf(kind) ?? GARDEN_KINDS[kind].price) : GARDEN_KINDS[kind].price);

/** The garden's asks with one thing less lying ready: something made leaves its cloth as it is handed over, while a plant stays. */
const without = (asking: GardenAsking, want: GardenWant): GardenAsking =>
  isGardenGood(want) && asking.goods[want] ? { ...asking, goods: { ...asking.goods, [want]: asking.goods[want] - 1 } } : asking;

/** What an ask still waits for. */
const wantsOpen = (ask: GardenAsk | null): GardenWant[] => ask?.wants.filter((want) => !ask.given.includes(want)) ?? [];

/** The words for the next step; before everything can be watered at once, watering is a tap on each plant. */
const stepKey = (step: PlainStep, tapToPour: boolean): TranslationKey => (step === 'pour' && tapToPour ? 'garden.pour.tap' : STEP_WORDS[step]);

const leadsToLesson = (step: GardenStep): boolean => step === 'learn' || step === 'wait' || step === 'save';

/** Friends came by: the newest one's face as a round button, with how many came. */
function CallersButton({ face, count, onPress }: { face: string | null; count: string; onPress: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('garden.came.title')}: ${count}`}
      reach="open"
      style={[styles.caller, FLOATS, { backgroundColor: colors.panel, shadowColor: colors.softShadow }]}
      testID="garden-callers"
    >
      <Avatar name="" size={MIN_TOUCH_TARGET - 4} photoUrl={face} />
      <View style={[styles.badge, dir.rtl ? styles.badgeLeft : styles.badgeRight, { backgroundColor: colors.gold }]}>
        <Text style={[styles.badgeText, { color: colors.textOnGold }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
          {count}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Over the world, which begins at the page's top edge.
  header: { zIndex: 3 },
  padded: { padding: layout.gutter },
  line: { fontSize: typography.sizes.text },
  center: { textAlign: 'center' },
  grow: { flex: 1 },
  corner: { position: 'absolute', gap: spacing.ms, alignItems: 'center' },
  atRight: { right: layout.gutter },
  atLeft: { left: layout.gutter },
  caller: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -spacing.xs, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  badgeRight: { right: -spacing.xs },
  badgeLeft: { left: -spacing.xs },
  badgeText: { fontSize: fitted(typography.sizes.text, BADGE_FIT), fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  tray: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl },
  refused: { paddingTop: spacing.ms, paddingHorizontal: layout.gutter },
  orchard: { gap: spacing.md },
  shedRow: { alignItems: 'center', gap: spacing.ms, padding: spacing.ms, borderRadius: radii.lg, marginTop: spacing.sm },
  shedPicture: { width: 48, height: 48 },
});
