import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useNavigation, useScrollToTop } from '@react-navigation/native';
import { AccessibilityInfo, Image, Platform, ScrollView, StyleSheet, View } from 'react-native';
import {
  GARDEN_KINDS,
  GARDEN_THEME_KINDS,
  GARDEN_WEEK_DAYS,
  LANDING_ORDER,
  cardPictureOf,
  gardenAsSeen,
  gardenGoals,
  gardenNextStep,
  gardenStepThing,
  gardenTap,
  grownPictureOf,
  hasUnlocked,
  hurryPrice,
  isCircleWork,
  isOpen,
  landingSquare,
  lookOf,
  stageOf,
  themeZerPrice,
  tileAt,
  topLevelOf,
  visitorOn,
  zerForGems,
  zerPriceOf,
  type GardenAnswer,
  type GardenKey,
  type GardenPay,
  type GardenMeadowSpot,
  type GardenStep,
  type GardenThemeKey,
  type GardenThingView,
  type GardenUnlock,
  type GardenVisitorKey,
  type GiftFlower,
} from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { generateRequestId } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { HeaderButton } from '../navigation/HeaderButton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useTabBarInset } from '../navigation/tabBarLayout';
import { useTabBarScroll } from '../navigation/tabBarScroll';
import { TabHeader } from '../navigation/TopBar';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { useDirection } from '../reports/direction';
import type { MadeCard } from '../roj/sending';
import { ShareCardSheet, useCardsOpen } from '../share/ShareCard';
import { Sheet } from '../stories/ui';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Skeleton } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { usePageWidth } from '../theme/pageWidth';
import { SheetSlot } from '../theme/SheetSlot';
import { useGarden, type GardenAction, type GardenResult } from './api';
import { NOTHING_STAGED, batchesOf, changeOf, costOf, squareKey, stageSquare, stagedFloor, type FloorTool, type Staged } from './floor';
import { GardenCameBy } from './GardenCameBy';
import { GardenDock, NextGlow, type DockButton } from './GardenDock';
import { GardenGift } from './GardenGift';
import { GoalsCard, VisitorAlbum } from './GardenGoals';
import { GardenNewroz } from './GardenNewroz';
import { useGardenLight } from './light';
import { GardenLooks, lookName } from './GardenLooks';
import { GardenPurse, type Flight, type Reward } from './GardenPurse';
import { GardenScene, SHOWER_MS, pictureOf, thingPoint, type SceneThing, type SceneVisitor } from './GardenScene';
import { Keeper } from './Keeper';
import { useMoment } from './moment';
import { gardenName, kindLabel, kindNamed, newOnDay, stageWords, tileName, visitorCame, visitorLabel } from './names';
import { PathsTray } from './PathsTray';
import { PlaceTray } from './PlaceTray';
import { SeedShopSheet } from './SeedShop';
import { ThingDetail } from './ThingDetail';
import { arrivingVisitor, localDay, useGardenSeen, visitorSquare } from './visits';
import { WellCard } from './WellCard';
import { useWellLeft } from './well';

/** How long things that have just grown are marked to spring up, and how long drops fall and a sign bursts. */
const SPRING_MS = 900;
const RAIN_MS = 1000;
const BURST_MS = 700;
/** How long a thing let go over a free square takes to touch down there. */
const LAND_MS = 200;
/** The painting's shape: the view it is seen through is this much taller than wide. */
const SCENE_TALL = 460 / 360;
/** How many gems fly to the purse from a pick, fewest and most, and how many drops from a fetch. */
const GEMS_FLYING = { least: 3, most: 5 } as const;
const DROPS_FLYING = 3;
/** Nothing held back in the purse: every chip shows what is held. */
const NOTHING_HELD: Record<Reward, number | null> = { gem: null, water: null };

/** How small the picture may get to fit above a tray: small enough to draw paths on, and most of its size to aim at a square. */
const LEAST_DRAWN = 200;
const LEAST_AIMED = 0.8;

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

/** The line under the garden saying the one thing worth doing next, but fetching, which the full well's own card says. */
type SaidStep = Exclude<GardenStep, 'fetch'>;
const STEP_WORDS: Record<SaidStep, TranslationKey> = {
  gift: 'garden.step.gift',
  pick: 'garden.step.pick',
  pour: 'garden.step.pour',
  land: 'garden.step.land',
  plant: 'garden.step.plant',
  raise: 'garden.step.raise',
  save: 'garden.step.save',
  wait: 'garden.step.wait',
  learn: 'garden.step.learn',
};

/** Refusals that are part of the garden's rules rather than failures, said calmly in the garden's own words. */
const CALM: Partial<Record<string, TranslationKey>> = {
  GARDEN_GROWING: 'garden.raise.growing',
  GARDEN_AT_TOP: 'garden.raise.top',
  GARDEN_KEEPSAKE: 'garden.raise.keepsake',
  GARDEN_ENOUGH: 'garden.shop.enough',
  GARDEN_GEMS_ONLY: 'garden.shop.gemsOnly',
  GARDEN_NO_GIFT: 'garden.gift.gone',
};

/** What each place below the garden is, said to screen readers: who keeps it and what it opens. */
const PLACE_WORDS: Record<GardenMeadowSpot, TranslationKey> = {
  hut: 'garden.place.hut',
  market: 'garden.place.market',
  orchard: 'garden.place.orchard',
  fire: 'garden.place.fire',
};

type Standing = GardenThingView & { u: number; v: number };

/** A tap's request key, kept so a retry of that same tap, after the network dropped it, is not paid twice. */
interface Attempt {
  /** what the tap asked for, so a different ask gets a key of its own */
  ask: string;
  requestId: string;
}

/**
 * The learner's garden on its hill above the clouds, as on the website (web/src/garden/GardenPage.tsx). Water is
 * fetched from the well, which then rests a while, or is fetched at once for the gems its wait costs; "Water
 * everything" pours it over all that still grows, and each thing can be watered on its own. Lessons wake the garden for
 * the day and earn the gems. Harvest kinds, once grown, gather a few gems on each day the learner learns, to be picked;
 * decorations make the hill beautiful, and trees bear a crop now and then. A tap picks what is ready and fetches a full
 * well, its gems or drops flying to the purse on the sky; anything else opens what it is and how far it has come, with
 * moving, the shed and raising it a level. The thing the next step is done on is pointed at, and the dock under the
 * picture holds the rest. Something bought or taken out of the shed is shown on a good square first, and a tap on any
 * other sets it down there; every change of place can be taken back. Paths are laid tile by tile and tried out on the hill before they are paid for. A goals card
 * shows the way without pressing, a beautiful garden brings visiting animals (once each, then one a day), and rain
 * greets a learner back after a week without fetching. The seed shop sells kinds and potions for gems, the rare trees
 * for Zêr to adults, and the next ring of land opens for gems once enough drops are poured; adults may pay for
 * decorations and paths in Zêr instead. Below the garden stand Xezo's hut, which keeps the shed, Hamo's stall, which is
 * the seed shop, and the old apple tree where Hevalo says what to do next and shows the goals. `seeds` opens the seed
 * shop at once (the Shop's garden row, the first chest), then `onSeedsShown` is called so it opens once. The garden is a
 * tab; `onExit` makes it a page with a way back, as on a child's profile.
 */
export function GardenScreen({ onExit, seeds = false, onSeedsShown }: { onExit?: () => void; seeds?: boolean; onSeedsShown?: () => void }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { user, client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const width = usePageWidth();
  // How tall the page above the paths tray is, which the painting fits itself into while paths are laid.
  const [room, setRoom] = useState(0);
  const number = useCallback((n: number) => formatNumber(n, locale), [locale]);
  const { answer, at, error, missing, load, act, setGems, arrange } = useGarden();
  const light = useGardenLight(answer?.garden.theme ?? 'default');
  const seen = useGardenSeen(user?.id ?? null);
  const [selected, setSelected] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [coming, setComing] = useState<Coming | null>(null);
  const [undo, setUndo] = useState<readonly Was[]>([]);
  const [shop, setShop] = useState(seeds);
  /** The garden as it stands, being shown to friends. */
  const [showing, setShowing] = useState<MadeCard | null>(null);
  const [showUp, setShowUp] = useState(false);
  const cardsOpen = useCardsOpen();
  const seedsShown = useEffectEvent(() => onSeedsShown?.());
  useEffect(() => {
    if (!seeds) return;
    setShop(true);
    seedsShown();
  }, [seeds]);
  const inTab = onExit === undefined;
  const tabInset = useTabBarInset();
  const tabScroll = useTabBarScroll();
  const [shed, setShed] = useState(false);
  const [album, setAlbum] = useState(false);
  const [looks, setLooks] = useState(false);
  const [orchard, setOrchard] = useState(false);
  const [newroz, setNewroz] = useState(false);
  const [tilesPay, setTilesPay] = useState<GardenPay>('gewher');
  const [busy, setBusy] = useState<string | null>(null);
  // The newest visit read, so the card stays away until a friend comes by again, even as the garden is read anew.
  // How far friends' visits were read here: everyone's under '', and those of one friend visited back under theirs.
  const [cameRead, setCameRead] = useState<Readonly<Record<string, string>>>({});
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // A word about the thing whose sheet is open, said in the sheet, where the eye is.
  const [said, setSaid] = useState<{ id: string; text: string } | null>(null);
  const [revealed, setRevealed] = useState<{ id: string; n: number }>({ id: '', n: 0 });
  const [welcome, setWelcome] = useState<string | null>(null);
  const [grew, springUp] = useMoment(SPRING_MS, NONE, reduce);
  const [rain, rainOn] = useMoment(RAIN_MS, NONE, reduce);
  const [shower, showerOn] = useMoment(SHOWER_MS, false, reduce);
  const [picked, burst] = useMoment(BURST_MS, NO_SIGNS, reduce);
  // While a thing is carried the page holds still under the finger.
  const [carrying, setCarrying] = useState(false);
  // Laying paths: the tool in hand, and the squares changed but not yet laid.
  const [paths, setPaths] = useState(false);
  const [tool, setTool] = useState<FloorTool>('gravel');
  const [staged, setStaged] = useState<Staged>(NOTHING_STAGED);
  const stagedNow = useRef<Staged>(NOTHING_STAGED);
  // The animal greeted on this visit stays the one shown until the screen is left.
  const [guest, setGuest] = useState<GardenVisitorKey | null>(null);
  // Rewards flying to the purse, and the numbers their chips keep showing until they land.
  const [flights, setFlights] = useState<Flight[]>([]);
  const [held, setHeld] = useState(NOTHING_HELD);
  const flightKey = useRef(0);
  const welcomed = useRef(new Set<string>());
  const flying = useRef(new Set<string>());
  const attempts = useRef(new Map<string, Attempt>());
  const scroller = useRef<ScrollView>(null);
  useScrollToTop(scroller);
  // The painting is as wide as the page allows, edge to edge on a phone; while paths are laid or a square is chosen it
  // shrinks to fit above the tray, so the whole hill is in reach without the page scrolling.
  const full = Math.min(width, layout.page);
  const placing = moving !== null || coming !== null;
  const least = placing ? full * LEAST_AIMED : LEAST_DRAWN;
  const side = (paths || placing) && room > 0 ? Math.max(least, Math.min(full, (room - spacing.sm) / SCENE_TALL)) : full;

  // Keepsakes that arrived when the garden was opened, or read again after a lesson, are each said once.
  useEffect(() => {
    if (!answer) return;
    const came = answer.garden.things.filter((x) => answer.arrived.includes(x.id) && !welcomed.current.has(x.id));
    if (came.length === 0) return;
    for (const x of came) welcomed.current.add(x.id);
    setNote(t('garden.keepsake.arrived', { name: came.map((x) => kindNamed(t, x.kind).name).join(', ') }));
  }, [answer, t]);

  // Zêr waits for the end of the first week of learning, as the looks do.
  const sent = answer?.garden ?? null;
  const garden = useMemo(() => (sent ? { ...sent, zerBuys: sent.zerBuys && hasUnlocked(sent.days, 'week') } : null), [sent]);
  const opened = (what: GardenUnlock): boolean => hasUnlocked(garden?.days, what);
  const visiting = opened('visitors');
  const well = garden?.well ?? null;
  const left = useWellLeft(well?.readyIn ?? null, at);
  const filled = left === 0;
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
  const thing = selected ? (things.find((x) => x.id === selected) ?? null) : null;
  const drinks = standing.some((x) => x.toward !== null);
  const goals = useMemo(() => (garden ? gardenGoals(garden) : null), [garden]);
  const beauty = goals?.beauty ?? 0;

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
    setWelcome(line);
    announce(line);
  }, [seenLoaded, seenNow.rain, drops, markRain, showerOn, t, number]);

  // What today's learning day brought is said once on this phone; the gift card says the first day's itself, and the
  // last day's is told after the lesson, so a garden that had everything before the week was counted is told nothing.
  const days = garden?.woke ? (garden.days ?? 0) : 0;
  useEffect(() => {
    if (!seenLoaded || days < 2 || days >= GARDEN_WEEK_DAYS || days <= (seenNow.told ?? 0)) return;
    markTold(days);
    const line = newOnDay(t, days, number).join(' ');
    setNote((was) => (was ? `${was} ${line}` : line));
    announce(line);
  }, [seenLoaded, seenNow.told, days, markTold, t, number]);

  // The animal visiting today: one newly met that this phone has not greeted, else each met one in turn, a day each;
  // animals come from the visitors' day of the first week.
  const arriving = seenLoaded && garden && visiting ? arrivingVisitor(beauty, seenNow.met) : null;
  useEffect(() => {
    if (!arriving || guest) return;
    setGuest(arriving.kind);
    markMet(arriving.greeted);
    // An arrival is heard, never felt: buzzes answer only what the learner did (feedback/haptics.ts).
    playSound('garden-visitor');
    const line = visitorCame(t, arriving.kind);
    // A keepsake said on opening keeps its line; the visitor is said after it.
    setNote((was) => (was ? `${was} ${line}` : line));
    announce(line);
  }, [arriving, guest, markMet, t]);
  const visitorKind = garden && seenLoaded && visiting ? (guest ?? visitorOn(beauty, localDay(), null)) : null;
  const [visitorU, visitorV] = garden ? visitorSquare(garden.level, standing) : [0, 0];
  const visitor: SceneVisitor | null = visitorKind ? { kind: visitorKind, u: visitorU, v: visitorV, arriving: guest === visitorKind } : null;

  /** Says what an answer did: what grew, what came ready, what was picked. */
  const tell = useCallback(
    (res: GardenAnswer, extra: string[] = []) => {
      const byId = new Map(res.garden.things.map((x) => [x.id, x]));
      const lines = [...extra];
      for (const g of res.grew) {
        const x = byId.get(g.id);
        if (x) lines.push(t('garden.grew', { name: kindNamed(t, x.kind).name }));
      }
      for (const id of res.ready) {
        const x = byId.get(id);
        if (x) lines.push(t('garden.readyNow', { name: kindNamed(t, x.kind).name }));
      }
      setNote(lines.length > 0 ? lines.join(' ') : null);
      const sprang = [...res.grew.map((g) => g.id), ...res.ready];
      if (sprang.length > 0) springUp(new Set(sprang));
      if (res.grew.length > 0) {
        haptic('celebrate');
        playSound('tree-grow');
      }
      return lines;
    },
    [springUp, t],
  );

  /**
   * Runs an action once at a time for each key, so a second tap while the first is on its way does nothing. A refusal
   * that is one of the garden's rules is said calmly, with no buzz; anything else is felt and said as a failure.
   */
  const run = useCallback(
    async (key: string, action: GardenAction, body?: Record<string, unknown>, calm?: (code: string) => string | null): Promise<GardenResult | null> => {
      if (flying.current.has(key)) return null;
      flying.current.add(key);
      setBusy(key);
      setFailed(null);
      // A word left from the last answer would read as this one's.
      setSaid(null);
      const res = await act(action, body);
      flying.current.delete(key);
      setBusy(null);
      if (!res.ok) {
        const known = res.code ? (calm?.(res.code) ?? (CALM[res.code] ? t(CALM[res.code]!) : null)) : null;
        if (known) playSound('tree-refuse');
        else haptic('error');
        setFailed(known ?? res.error);
      }
      return res;
    },
    [act, t],
  );

  /**
   * The request key for a tap: new for every tap, except a retry of the same ask after the last one never got an
   * answer, which reuses its key so the server pays it once.
   */
  const attemptFor = (slot: string, ask: string): string => {
    const was = attempts.current.get(slot);
    if (was && was.ask === ask) return was.requestId;
    const requestId = generateRequestId();
    attempts.current.set(slot, { ask, requestId });
    return requestId;
  };
  /** Keeps a tap's key for a retry only when its answer was lost on the way; otherwise the next tap is a new one. */
  const settle = (slot: string, res: GardenResult | null): void => {
    // No result means the tap was dropped while the first was on its way; that one settles its own key.
    if (!res || (!res.ok && res.offline)) return;
    attempts.current.delete(slot);
  };

  /** Keeps a chip at what it shows while a reward for it may be on its way; under Reduce Motion it never waits. */
  const hold = (kind: Reward, now: number): void => {
    if (!reduce) setHeld((h) => ({ ...h, [kind]: h[kind] ?? now }));
  };
  const release = (kind: Reward): void => setHeld((h) => (h[kind] === null ? h : { ...h, [kind]: null }));
  /** Sends a few rewards flying from a thing on the hill to their chip, which counts them once they land. */
  const fly = (kind: Reward, id: string, count: number): void => {
    const from = garden && !reduce ? thingPoint(garden.level, side, standing, id) : null;
    if (!from) return release(kind);
    flightKey.current += 1;
    const key = flightKey.current;
    setFlights((f) => [...f, { key, kind, count, from }]);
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
   * Fetches the well: free when it is full, or at once for `pay`, the gems its wait cost as shown, the most the server
   * may take. One key serves every retry while an answer is lost, so a fetch is never paid twice.
   */
  const fetchWell = async (pay?: number): Promise<void> => {
    if (!garden || !well) return;
    const slot = 'fetch';
    const requestId = attemptFor(slot, well.id);
    hold('water', garden.water);
    const calm = (code: string): string | null => {
      if (code === 'GARDEN_HURRY_PRICE') return t('garden.well.priceChanged');
      if (code === 'GARDEN_WELL_RESTING') return t('garden.well.resting');
      if (code === 'GARDEN_WATER_FULL') return t('garden.well.store');
      if (code === 'INSUFFICIENT_FUNDS') return t('gems.short', { count: number(Math.max(1, (pay ?? 0) - garden.gewher)) });
      return null;
    };
    const res = await run(slot, 'fetch', pay === undefined ? { requestId } : { requestId, pay }, calm);
    settle(slot, res);
    if (!res) return;
    if (!res.ok) {
      release('water');
      // The server read the wait differently: the well is shown again as it stands, with its price now.
      if (res.code === 'GARDEN_HURRY_PRICE' || res.code === 'GARDEN_WELL_RESTING') void load();
      return;
    }
    haptic('correct');
    playSound('tree-water');
    springUp(new Set([well.id]));
    fly('water', well.id, DROPS_FLYING);
    const line = t('garden.well.fetched', { count: number(res.answer.water) });
    setNote(line);
    // Fetched from its sheet, the line is said there too, where the eye is.
    if (selected === well.id) setSaid({ id: well.id, text: line });
    announce(line);
  };

  const pick = async (id: string): Promise<void> => {
    // What pays gems keeps the gems shown until those picked have flown to the purse.
    const pays = (things.find((x) => x.id === id)?.pays ?? 0) > 0;
    if (pays && garden) hold('gem', garden.gewher);
    const res = await run(`harvest:${id}`, 'harvest', { id });
    if (!res) return;
    if (!res.ok) {
      release('gem');
      return;
    }
    const got = res.answer;
    haptic('correct');
    playSound('reward');
    burst(new Map([[id, got.gewher > 0 ? 'gem' : 'gift']]));
    if (got.gewher > 0) fly('gem', id, Math.min(GEMS_FLYING.most, Math.max(GEMS_FLYING.least, got.gewher)));
    else release('gem');
    // What was paid reads as one short sentence, so a gift or a word about tomorrow follows it cleanly.
    const amounts: string[] = [];
    if (got.gewher > 0) amounts.push(t(got.gewher === 1 ? 'garden.harvested.one' : 'garden.harvested', { count: number(got.gewher) }));
    if (got.zer > 0) amounts.push(t('garden.harvested.zer', { count: number(got.zer) }));
    const paid = amounts.length > 0 ? [`${amounts.join(' · ')}.`] : [];
    if (got.bagGift) paid.push(t('garden.harvested.gift', { name: got.bagGift.name }));
    if (got.cropLater) paid.push(t('garden.cropLater'));
    const lines = tell(got, paid.length > 0 ? paid : [t('garden.picked')]);
    setSaid({ id, text: lines.join(' ') });
    if (!got.garden.things.some((x) => x.id === id)) setSelected(null);
  };

  /** Shows something on the square it would stand well on, with the whole hill to choose another from. */
  const bring = (id: string | null, kind: GardenKey, pay: GardenPay): boolean => {
    const spot = garden && landingSquare({ level: garden.level, things: garden.things }, kind);
    if (!spot) return false;
    setNote(null);
    setFailed(null);
    setComing({ id, kind, pay, u: spot[0], v: spot[1] });
    scroller.current?.scrollTo({ y: 0, animated: false });
    return true;
  };

  /** A kind chosen in the shop looks for its square before it is paid for; with none free it is bought into the shed. */
  const choose = (kind: GardenKey, pay: GardenPay): void => {
    if (bring(null, kind, pay)) setShop(false);
    else void buy(kind, pay);
  };

  /** Buys a kind with gems, or with Zêr where `pay` asks it and the kind may be paid that way, and sets it down `at` a square. */
  const buy = async (kind: GardenKey, pay: GardenPay = 'gewher', spot?: { u: number; v: number }): Promise<void> => {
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
    setShop(false);
    const name = kindNamed(t, kind).name;
    const got = res.answer;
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
    if (landed && landed.u !== null) springUp(new Set([landed.id]));
    const line = landed && landed.u === null ? t('garden.shop.toShed', { name }) : t('garden.gift.planted', { name });
    setNote(line);
    announce(line);
  };

  /** Raises a thing a level for gems; a new look is shown off in its sheet with a sound and a stronger feel. */
  const raise = async (x: GardenThingView): Promise<void> => {
    if (!garden || !x.raise) return;
    const slot = `raise:${x.id}`;
    const requestId = attemptFor(slot, `${x.id}@${x.level}`);
    const short = (code: string): string | null => (code === 'INSUFFICIENT_FUNDS' ? t('gems.short', { count: number(Math.max(1, (x.raise?.gewher ?? 0) - garden.gewher)) }) : null);
    const res = await run(slot, 'raise', { id: x.id, requestId }, short);
    settle(slot, res);
    if (!res?.ok) return;
    const now = res.answer.garden.things.find((y) => y.id === x.id);
    if (!now) return;
    const name = kindNamed(t, x.kind).name;
    const looks = lookOf(x.kind, now.level) > lookOf(x.kind, x.level);
    const line = looks
      ? t('garden.look.new', { name, look: number(lookOf(x.kind, now.level)), looks: number(lookOf(x.kind, topLevelOf(x.kind))) })
      : t('garden.raise.done', { name, level: number(now.level) });
    if (looks) {
      haptic('celebrate');
      playSound('garden-look');
      setRevealed((r) => ({ id: x.id, n: r.n + 1 }));
    } else {
      haptic('correct');
      playSound('garden-raise');
    }
    setSaid({ id: x.id, text: line });
    announce(line);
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
      setComing(null);
      void dropTo(coming.id, u, v);
      return;
    }
    setComing({ ...coming, u, v });
    void buy(coming.kind, coming.pay, { u, v });
  };
  const startMoving = (id: string): void => {
    setSelected(null);
    setNote(null);
    setFailed(null);
    setMoving(id);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };
  const leavePlacing = (): void => {
    setMoving(null);
    setComing(null);
    setFailed(null);
  };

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

  /** Keeps where a thing was, so that its change of place can be taken back while the page is open. */
  const remember = (was: Was): void => setUndo((all) => [...all, { id: was.id, u: was.u, v: was.v }]);
  const takeBack = (): void => {
    const last = undo.at(-1);
    if (!last) return;
    setUndo((all) => all.slice(0, -1));
    if (last.u !== null && last.v !== null && standing.some((x) => x.u === last.u && x.v === last.v)) refuse(last.id, last.u, last.v);
    else void dropTo(last.id, last.u, last.v, true);
  };
  useFocusEffect(useCallback(() => () => setUndo([]), []));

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
    setNote(t('garden.land.opened'));
  };

  /** Changes the floor under a square with the tool in hand, tried out on the hill until it is laid. */
  const paint = (u: number, v: number, tap: boolean): void => {
    if (!garden) return;
    const next = stageSquare(stagedNow.current, garden.tiles, u, v, tool, tap);
    if (!next) return;
    setFailed(null);
    stagedNow.current = next;
    setStaged(next);
    const key = squareKey(u, v);
    const now = next.has(key) ? next.get(key)! : (tileAt(garden.tiles, u, v)?.kind ?? null);
    haptic('tap');
    playSound(now === null ? 'garden-lift' : 'garden-lay');
  };
  const putBack = (): void => {
    stagedNow.current = NOTHING_STAGED;
    setStaged(NOTHING_STAGED);
  };
  const startPaths = (): void => {
    putBack();
    setFailed(null);
    setNote(null);
    setPaths(true);
    scroller.current?.scrollTo({ y: 0, animated: !reduce });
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
          const left = new Map([...stagedNow.current].filter(([key, kind]) => {
            const [u, v] = key.split(',').map(Number) as [number, number];
            return (tileAt(tiles, u, v)?.kind ?? null) !== kind;
          }));
          stagedNow.current = left;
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

  /**
   * A place below the garden tapped: the hut opens the shed, the stall the seed shop, the apple tree Hevalo's goals and
   * the Newroz fire the festival.
   */
  const visit = (place: GardenMeadowSpot): void => {
    haptic('select');
    playSound('tree-touch');
    setFailed(null);
    setSelected(null);
    if (place === 'hut') setShed(true);
    else if (place === 'market') setShop(true);
    else if (place === 'fire') setNewroz(true);
    else setOrchard(true);
  };

  const came = (garden?.visits ?? []).filter((v) => v.at > (cameRead[''] ?? '') && v.at > (cameRead[v.id] ?? ''));
  /** Puts friends' visits away, one friend's or everyone's, and tells the server; a failure only shows them again next time. */
  const readVisits = (from = ''): void => {
    const newest = came.find((v) => !from || v.id === from);
    if (newest) setCameRead((was) => ({ ...was, [from]: newest.at }));
    void client.post('/me/garden/visits/seen', from ? { from } : undefined);
  };

  const visitorTap = (): void => {
    if (!visitorKind) return;
    haptic('select');
    playSound('tree-touch');
    const line = t('garden.visitor.here', { name: visitorLabel(t, visitorKind) });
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
  // The next step, and what a tap does, read the well as it stands this second, so "fetch" follows the moment it fills.
  const live = garden ? { ...garden, things, well: well ? { ...well, readyIn: left, hurry: hurryPrice(left) } : null } : null;
  const step = live ? gardenNextStep(live) : 'learn';
  // The thing the next step is done on is pointed at in the picture, while no sheet covers it.
  const target = live ? gardenStepThing(live, step, !opened('pourAll')) : null;
  const sheetOpen = (thing !== null && !placing && !paths) || shop || shed || album || orchard || looks || newroz || showUp;
  // While the well fills or gems are saved, as when nothing else waits, a lesson is the way on.
  const leads = leadsToLesson(step);
  /** The gems held and the gems the next land asks, for the line that says to save them. */
  const saved = { have: number(garden?.gewher ?? 0), need: number(garden?.next?.price ?? 0) };
  const learn = (): void => navigation.navigate('NextLesson');

  // The garden is called by its owner's name, in Kurdish in every language, with what it means beneath it where that is another.
  const { name, meaning } = gardenName(t);

  // The dock's buttons, each as the first week opens it; the one the next step is done with glows.
  const dock: DockButton[] = [];
  if (garden && opened('pourAll')) {
    dock.push({
      key: 'water',
      icon: 'water',
      label: t('garden.dock.water'),
      name: t('garden.pour'),
      badge: number(garden.water),
      busy: busy === 'water',
      disabled: garden.water === 0 || !drinks,
      whyDisabled: garden.water === 0 ? t('garden.pour.none') : t('garden.pour.nothing'),
      next: step === 'pour',
      onPress: () => void pour(),
      testID: 'garden-pour',
    });
  }
  dock.push({ key: 'shop', icon: 'cart', label: t('garden.shop'), next: step === 'plant', onPress: () => setShop(true), testID: 'garden-open-shop' });
  if (opened('paths')) dock.push({ key: 'paths', icon: 'tiles', label: t('garden.paths'), onPress: startPaths, testID: 'garden-open-paths' });
  if (visiting) dock.push({ key: 'album', icon: 'star', label: t('garden.album'), onPress: () => setAlbum(true), testID: 'garden-open-album' });
  if (opened('week')) dock.push({ key: 'looks', icon: 'palette', label: t('garden.looks'), onPress: () => setLooks(true), testID: 'garden-open-looks' });
  if (stored.length > 0) {
    const count = number(stored.length);
    dock.push({ key: 'shed', icon: 'home', label: t('garden.shed.title'), name: t('garden.shed', { count }), badge: count, onPress: () => setShed(true), testID: 'garden-open-shed' });
  }

  const share =
    garden && cardsOpen ? (
      <HeaderButton
        icon="share"
        label={t('share.title')}
        onPress={() => {
          setShowing({ card: { of: 'garden', unit: 0, title: null, garden: gardenAsSeen(garden) } });
          setShowUp(true);
        }}
        testID="garden-share"
      />
    ) : undefined;

  return (
    <GradientBackground>
      {onExit ? <ScreenHeader title={name} onBack={onExit} browse right={share} /> : <TabHeader title={name} action={share} />}
      <AsyncBoundary loading={!answer && !error && !missing} error={!answer ? error : null} onRetry={load} skeleton={<Skeleton width="100%" height={full * SCENE_TALL} radius={radii.none} />}>
        {() =>
          missing ? (
            <Text style={[styles.line, styles.padded, { color: colors.textSecondary }]}>{t('garden.soon')}</Text>
          ) : !garden || !goals ? null : (
            <View style={styles.fill}>
              <ScrollView
                ref={scroller}
                style={styles.fill}
                onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
                contentContainerStyle={paths || placing ? styles.drawing : [styles.content, inTab ? { paddingBottom: tabInset } : null]}
                onScroll={inTab ? tabScroll : undefined}
                scrollEventThrottle={64}
                showsVerticalScrollIndicator={false}
                // The page holds still while a thing is carried, and while paths are drawn, where a finger draws.
                scrollEnabled={!carrying && !paths}
                // While a square is chosen, the scrub gesture leaves that, as Cancel does, rather than the page.
                onAccessibilityEscape={placing ? leavePlacing : paths ? endPaths : undefined}
              >
                {meaning && !paths && !placing ? <Text style={[styles.line, styles.center, styles.meaning, { color: colors.textSecondary }]}>{meaning}</Text> : null}
                {/* The purse sits on the picture's sky, where what is picked and fetched flies into it. */}
                <View style={[styles.stage, { width: side }]}>
                  <GardenPurse
                    water={garden.water}
                    gems={garden.gewher}
                    zer={garden.zerBuys ? garden.zer : null}
                    held={held}
                    number={number}
                    flights={flights}
                    onLanded={landed}
                  />
                  <GardenScene
                    level={garden.level}
                    theme={garden.theme ?? 'default'}
                    things={standing}
                    tiles={floor}
                    width={side}
                    label={t('garden.scene')}
                    selected={selected}
                    grew={grew}
                    rain={rain}
                    shower={shower}
                    visitor={visitor}
                    onVisitor={visitorTap}
                    visitorLabel={visitorKind ? visitorLabel(t, visitorKind) : undefined}
                    onThing={
                      paths || placing
                        ? undefined
                        : (id) => {
                            // One tap does the obvious thing: what is ready is picked and a full well fetched, at once.
                            const view = things.find((x) => x.id === id);
                            const does = live && view ? gardenTap(live, view) : 'open';
                            if (does === 'pick') void pick(id);
                            else if (does === 'fetch') void fetchWell();
                            else {
                              haptic('select');
                              playSound('tree-touch');
                              setFailed(null);
                              setSelected(id);
                            }
                          }
                    }
                    onCarry={(id) => {
                      setCarrying(id !== null);
                      if (id) playSound('tree-touch');
                    }}
                    onDrop={paths || placing || !opened('move') ? undefined : (id, u, v) => void dropTo(id, u, v)}
                    onRefuse={refuse}
                    onDropClosed={() => {
                      playSound('tree-refuse');
                      const why = t('garden.move.closed');
                      setNote(why);
                      announce(why);
                    }}
                    onSquare={placing && !paths ? placeAt : undefined}
                    moving={moving}
                    waiting={waiting}
                    onMove={opened('move') && !placing ? startMoving : undefined}
                    moveLabel={t('garden.move')}
                    thingLabel={label}
                    squareLabel={(u, v) => {
                      const there = standing.find((x) => x.u === u && x.v === v && x.id !== moving);
                      return there ? t('garden.move.taken', { name: kindNamed(t, there.kind).name }) : t('garden.move.here', { row: number(v + 1), column: number(u + 1) });
                    }}
                    onPaint={paths ? paint : undefined}
                    onPaintClosed={() => {
                      haptic('wrong');
                      setFailed(t('garden.paths.closed'));
                    }}
                    paintLabel={(u, v) => {
                      const kind = tileAt(floor, u, v)?.kind;
                      return t('garden.paths.square', { row: number(v + 1), column: number(u + 1), tile: kind ? tileName(t, kind) : t('garden.paths.grass') });
                    }}
                    onPlace={paths || placing ? undefined : visit}
                    placeLabel={(place) => t(PLACE_WORDS[place])}
                    fire={garden.festival?.stage ?? null}
                    light={light}
                    pointAt={placing || paths || sheetOpen ? null : target}
                    critters
                    quiet={sheetOpen || placing || paths || busy !== null}
                  />
                  {undo.length > 0 && !placing && !paths && !carrying ? (
                    <Pressable
                      onPress={takeBack}
                      accessibilityRole="button"
                      accessibilityLabel={t('common.undo')}
                      style={({ pressed }) => [styles.undo, dir.rtl ? styles.undoLeft : styles.undoRight, { backgroundColor: colors.panel, opacity: pressed ? pressedDim : 1 }]}
                      testID="garden-undo"
                    >
                      <Icon name="undo" size={22} color={colors.textPrimary} />
                    </Pressable>
                  ) : null}
                </View>

                {paths || placing ? null : (
                  <View style={styles.below}>
                    {/* Right under the picture, with what the garden says just below it. */}
                    <GardenDock buttons={dock} />

                    {welcome ? (
                      <View style={[styles.welcome, { flexDirection: dir.row, backgroundColor: colors.surface }]} accessibilityLiveRegion="polite" testID="garden-rain-line">
                        <Icon name="water" size={18} />
                        <Text style={[styles.line, styles.grow, dir.text, { color: colors.textPrimary }]}>{welcome}</Text>
                      </View>
                    ) : null}
                    {note ? (
                      <Text style={[styles.line, styles.center, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" testID="garden-note">
                        {note}
                      </Text>
                    ) : null}
                    {failed ? (
                      <Text style={[styles.line, styles.center, { color: colors.danger }]} accessibilityRole="alert" testID="garden-failed">
                        {failed}
                      </Text>
                    ) : null}
                    {/* Until a lesson has woken it today, the garden says how its day works; the way to a lesson stays one tap away. */}
                    {!woke ? (
                      <View style={styles.step} testID="garden-woke">
                        <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{t('garden.woke')}</Text>
                        {leads ? <ClayButton label={t('garden.step.learnGo')} size="compact" variant="outline" onPress={learn} testID="garden-learn" /> : null}
                      </View>
                    ) : null}
                    {/* A full well says so on its own card, right under this line, with the button to fetch it. */}
                    {/* The gift's own card, right under this line, says the gift step itself. */}
                    {!note && !failed && step !== 'fetch' && step !== 'gift' && (woke || step !== 'learn') ? (
                      <Step step={step} saved={saved} tapToPour={!opened('pourAll')} onLearn={woke ? learn : undefined} />
                    ) : null}

                    {garden.gift ? <GardenGift busy={busy?.startsWith('gift:') ? (busy.slice(5) as GiftFlower) : null} onChoose={(kind) => void plantGift(kind)} /> : null}

                    {came.length > 0 ? (
                      <GardenCameBy
                        visits={came}
                        onRead={() => readVisits()}
                        onVisit={(id) => {
                          readVisits(id);
                          navigation.navigate('FriendGarden', { userId: id });
                        }}
                      />
                    ) : null}

                    {well ? (
                      <WellCard
                        level={things.find((x) => x.id === well.id)?.level ?? 1}
                        drops={well.drops}
                        left={left}
                        water={garden.water}
                        gems={garden.gewher}
                        busy={busy === 'fetch'}
                        number={number}
                        onFetch={(pay) => void fetchWell(pay)}
                      />
                    ) : null}

                    <GoalsCard goals={goals} number={number} onLearn={learn} onAlbum={visiting ? () => setAlbum(true) : undefined} />

                    {garden.next ? (
                      <View style={[styles.land, { backgroundColor: colors.surface }]} testID="garden-land">
                        <Text style={[styles.landTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
                          {t('garden.land.title')}
                        </Text>
                        <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>
                          {garden.next.dropsLeft > 0 ? t('garden.land.drops', { count: number(garden.next.dropsLeft) }) : t('garden.land.sub')}
                        </Text>
                        <View>
                          {step === 'land' ? <NextGlow style={styles.landGlow} /> : null}
                          <ClayButton
                            label={t('garden.land.price', { count: number(garden.next.price) })}
                            icon="gem"
                            variant="outline"
                            busy={busy === 'open'}
                            disabled={garden.next.dropsLeft > 0 || garden.gewher < garden.next.price}
                            whyDisabled={
                              garden.next.dropsLeft > 0
                                ? t('garden.land.drops', { count: number(garden.next.dropsLeft) })
                                : t('gems.short', { count: number(garden.next.price - garden.gewher) })
                            }
                            onPress={() => void openLand()}
                            testID="garden-open-land"
                          />
                        </View>
                      </View>
                    ) : (
                      <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{t('garden.land.all')}</Text>
                    )}
                  </View>
                )}
              </ScrollView>
              {paths ? (
                <>
                  {failed ? (
                    <Text style={[styles.line, styles.center, styles.padded, { color: colors.danger }]} accessibilityRole="alert" testID="garden-failed">
                      {failed}
                    </Text>
                  ) : null}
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
                    foot={inTab ? tabInset : undefined}
                  />
                </>
              ) : null}
              {placed ? (
                <PlaceTray
                  picture={placed.unpaid ? grownPictureOf(placed.kind) : cardPictureOf(placed.kind, placed.stage, placed.ready, placed.level ?? 1)}
                  words={failed ?? note ?? (roomless ? noRoom : t('garden.move.hint', { name: kindNamed(t, placed.kind).name }))}
                  wrong={failed !== null}
                  price={placed.unpaid && coming ? { in: coming.pay === 'zer' ? 'coin' : 'gem', amount: number(priceIn(coming.kind, coming.pay)) } : null}
                  busy={placed.unpaid && busy !== null}
                  onPlace={waiting ? () => placeAt(waiting.u, waiting.v) : undefined}
                  onCancel={leavePlacing}
                  foot={inTab ? tabInset : undefined}
                />
              ) : null}
            </View>
          )
        }
      </AsyncBoundary>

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
              left={left}
              onFetch={(pay) => void fetchWell(pay)}
              onWater={() => void pour(thing.id)}
              onPick={() => void pick(thing.id)}
              onMove={opened('move') ? () => startMoving(thing.id) : undefined}
              onShed={opened('shed') ? () => void toShed(thing) : undefined}
              onRaise={() => void raise(thing)}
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
            {stored.map((x) => (
              <View key={x.id} style={[styles.shedRow, { flexDirection: dir.row, backgroundColor: colors.surface }]} testID={`garden-shed-${x.id}`}>
                <Image source={pictureOf(cardPictureOf(x.kind, x.stage, x.ready, x.level))} style={styles.shedPicture} resizeMode="contain" accessibilityIgnoresInvertColors />
                <Text style={[styles.line, styles.grow, dir.text, { color: colors.textPrimary }]}>{kindLabel(t, x.kind)}</Text>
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
          <SeedShopSheet
            garden={garden}
            busy={busy}
            number={number}
            failed={failed}
            onBuy={choose}
            onGems={setGems}
            onClose={() => setShop(false)}
          />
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
                setShop(true);
              }}
            />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {orchard && garden && goals ? (
          <Sheet title={t('garden.orchard.title')} onClose={() => setOrchard(false)}>
            <View style={styles.orchard} testID="garden-orchard">
              <Keeper who="hevalo">
                {!woke ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.woke')}</Text> : null}
                {woke || !leads ? (
                  <Text style={[styles.line, dir.text, { color: colors.textSecondary }]} testID="garden-hevalo-says">
                    {step === 'fetch' ? t('garden.step.fetch', { count: number(well?.drops ?? 0) }) : t(stepKey(step, !opened('pourAll')), saved)}
                  </Text>
                ) : null}
              </Keeper>
              <GoalsCard
                goals={goals}
                number={number}
                onLearn={() => {
                  setOrchard(false);
                  learn();
                }}
                onAlbum={
                  visiting
                    ? () => {
                        setOrchard(false);
                        setAlbum(true);
                      }
                    : undefined
                }
              />
            </View>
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

      <SheetSlot>
        {album && garden ? (
          <Sheet title={t('garden.album')} onClose={() => setAlbum(false)}>
            <VisitorAlbum beauty={beauty} number={number} />
          </Sheet>
        ) : null}
      </SheetSlot>
      {showing ? <ShareCardSheet visible={showUp} card={showing} onClose={() => setShowUp(false)} /> : null}
    </GradientBackground>
  );
}

/** What a kind costs, paid as asked: the rare trees cost Zêr alone. */
const priceIn = (kind: GardenKey, pay: GardenPay): number => (pay === 'zer' ? (zerPriceOf(kind) ?? GARDEN_KINDS[kind].price) : GARDEN_KINDS[kind].price);

/** The words for the next step; before everything can be watered at once, watering is a tap on each plant. */
const stepKey = (step: SaidStep, tapToPour: boolean): TranslationKey => (step === 'pour' && tapToPour ? 'garden.pour.tap' : STEP_WORDS[step]);

const leadsToLesson = (step: GardenStep): boolean => step === 'learn' || step === 'wait' || step === 'save';

/** The one thing worth doing next, and while a lesson is the way on, the way to one. */
function Step({ step, saved, tapToPour, onLearn }: { step: SaidStep; saved: { have: string; need: string }; tapToPour: boolean; onLearn?: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={styles.step} testID={`garden-step-${step}`}>
      <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{t(stepKey(step, tapToPour), saved)}</Text>
      {onLearn && leadsToLesson(step) ? <ClayButton label={t('garden.step.learnGo')} size="compact" variant="outline" onPress={onLearn} testID="garden-learn" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingBottom: spacing.xxl, gap: spacing.md },
  drawing: { paddingBottom: spacing.sm, gap: spacing.md },
  padded: { padding: layout.gutter },
  meaning: { paddingHorizontal: layout.gutter },
  stage: { alignSelf: 'center' },
  below: { gap: spacing.md, paddingHorizontal: layout.gutter, width: '100%', maxWidth: layout.page, alignSelf: 'center' },
  line: { fontSize: typography.sizes.text },
  center: { textAlign: 'center' },
  grow: { flex: 1 },
  // Over the clouds in the picture's lower corner, clear of all that stands and of the purse.
  undo: { position: 'absolute', bottom: spacing.ms, width: 48, height: 48, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  undoLeft: { left: spacing.ms },
  undoRight: { right: spacing.ms },
  welcome: { alignItems: 'center', gap: spacing.sm, padding: spacing.ms, borderRadius: radii.lg },
  step: { alignItems: 'center', gap: spacing.sm },
  orchard: { gap: spacing.md },
  land: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.lg },
  landGlow: { position: 'absolute', top: -spacing.xs, bottom: -spacing.xs, left: -spacing.xs, right: -spacing.xs, borderRadius: radii.lg },
  landTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  shedRow: { alignItems: 'center', gap: spacing.ms, padding: spacing.ms, borderRadius: radii.lg, marginTop: spacing.sm },
  shedPicture: { width: 48, height: 48 },
});
