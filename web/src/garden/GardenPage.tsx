import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  GARDEN_KINDS,
  GARDEN_SIDE,
  GARDEN_THEME_KINDS,
  GARDEN_TILE_KEYS,
  GARDEN_WEEK_DAYS,
  HONEY_PER_FLOWER,
  LANDING_ORDER,
  numberText,
  TREE_CROP_DROPS,
  cardPictureOf,
  cropGewherOf,
  changeFloor,
  gardenBeauty,
  gardenNextStep,
  gardenStepThing,
  gardenTap,
  gardenUse,
  hasUnlocked,
  isOpen,
  isTree,
  lookOf,
  noTileStock,
  themeZerPrice,
  tileAt,
  topLevelOf,
  visitorOn,
  visitorPictureOf,
  visitorsMet,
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
  type MyGarden,
  type SeedShopSection,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { CoinIcon, GemIcon, GiftIcon, HomeIcon, PaletteIcon, ShopIcon, StarIcon, TilesIcon, WaterIcon } from '../components/icons';
import { useCountFit } from '../components/Count';
import { Sheet } from '../components/Sheet';
import { Skeleton } from '../components/Skeleton';
import { ErrorState } from '../components/states';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { requestId } from '../lib/api';
import { haptic } from '../lib/haptics';
import { playsMotion, prefersReducedMotion } from '../lib/motion';
import { playLessonSound } from '../lib/sounds';
import { GardenAlbum } from './GardenAlbum';
import { GardenCameBy } from './GardenCameBy';
import { GardenGift } from './GardenGift';
import { GardenGoals } from './GardenGoals';
import { GardenLooks, lookName } from './GardenLooks';
import { GardenNewroz } from './GardenNewroz';
import { GardenPaths } from './GardenPaths';
import { GardenScene, isPainted, pictureUrl, type GardenSceneHandle, type SceneThing, type SceneVisitor } from './GardenScene';
import { Keeper } from './Keeper';
import { SeedShop } from './SeedShop';
import { greetedCount, localDay, rainShownOn, rememberGreeted, rememberRain, rememberTold, toldDay } from './memory';
import { dailyWords, gardenName, kindAbout, kindLabel, kindNamed, newOnDay, stageWords, tileName, towardWords, visitorCame, visitorLabel } from './names';
import { changeBatches, squareKey, stageSquare, stagedChange, stagedTiles, type PathTool, type StagedFloor } from './paths';
import { useMoment } from './moment';
import { useGarden, type GardenAction, type GardenResult } from './useGarden';
import { useGardenLight } from './light';
import { WellCard, WellDetail, restWords, type GardenWell } from './Well';
import './garden.css';

/** How long a thing that has just grown keeps springing before it rests, and how long drops fall and a sign bursts. */
const SPRING_MS = 600;
const RAIN_MS = 1000;
const BURST_MS = 700;
/** How long rain falls over the whole garden when it welcomes a learner back. */
const SHOWER_MS = 2000;
/** How long a button that has done its work takes to fold away. */
const FOLD_MS = 240;
/** How long a thing let go over a free square takes to touch down there. */
const LAND_MS = 200;
/** How long a new look takes to lift and settle in the sheet. */
const REVEAL_MS = 300;
/** How long a reward takes to fly to the purse, how far apart the ones of a pick set off, and how long its count rises. */
const FLY_MS = 700;
const FLY_GAP_MS = 90;
const COUNT_MS = 500;
// How long a note and a refusal stay on the picture before the garden is clear again.
const NOTE_MS = 6000;
const FAILED_MS = 8000;

const NONE: ReadonlySet<string> = new Set();
const NO_SIGNS: ReadonlyMap<string, 'gem' | 'gift'> = new Map();
const NOTHING_STAGED: StagedFloor = new Map();

/** Whether a number has just gone up, for a moment, so what shows it can bounce. */
function useRose(n: number | undefined): boolean {
  const last = useRef(n);
  const [rose, setRose] = useState(false);
  useEffect(() => {
    const was = last.current;
    last.current = n;
    if (n === undefined || was === undefined || n <= was || prefersReducedMotion()) return;
    setRose(true);
    const timer = window.setTimeout(() => setRose(false), 420);
    return () => window.clearTimeout(timer);
  }, [n]);
  return rose;
}

/** Rewards on their way from the garden to the purse: from a thing to a chip, in the stage's own pixels. */
interface Flight {
  n: number;
  count: number;
  from: [number, number];
  to: [number, number];
  /** what the chip held before, which it shows until they land */
  was: number;
}

type Flights = Record<'gem' | 'water', Flight | null>;
const NO_FLIGHTS: Flights = { gem: null, water: null };

/** A purse count that holds `held` while rewards fly to it, then counts up from there to its new total. */
function useLanded(n: number | undefined, held: number | null): number | undefined {
  const [count, setCount] = useState<number | null>(null);
  const from = useRef<number | null>(null);
  // Before paint, so the new total never shows for a frame between the landing and the count.
  useLayoutEffect(() => {
    if (held !== null) {
      from.current = held;
      return;
    }
    const start = from.current;
    from.current = null;
    if (start === null || n === undefined || n <= start) return;
    let frame = 0;
    const began = performance.now();
    const step = (now: number): void => {
      const k = Math.min(1, (now - began) / COUNT_MS);
      setCount(k < 1 ? Math.round(start + (n - start) * (1 - (1 - k) ** 3)) : null);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    setCount(start);
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      setCount(null);
    };
  }, [held, n]);
  return held ?? count ?? n;
}

/**
 * Words for the one thing most worth doing next, said under the garden and by Hevalo under the apple tree; but fetching,
 * which the full well's own card says, right under the line, with its button.
 */
const STEP_WORDS: Record<Exclude<GardenStep, 'fetch'>, MessageKey> = {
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

/** What each place below the garden is, said to screen readers: who keeps it and what it opens. */
const PLACE_WORDS: Record<GardenMeadowSpot, MessageKey> = {
  hut: 'garden.place.hut',
  market: 'garden.place.market',
  orchard: 'garden.place.orchard',
  fire: 'garden.place.fire',
};

/** Actions that spend gems or Zêr: only one at a time, so a second tap never pays twice from a balance read once. */
const SPENDS = /^(buy|raise|tiles|open|fetch)/;

/**
 * Where today's visitor stands: the free open square nearest the front, then nearest the middle, so it is in sight
 * and never on a thing; the same square for the same garden.
 */
function visitorSquare(garden: MyGarden): [number, number] | null {
  let best: [number, number] | null = null;
  let score = -Infinity;
  for (let u = 0; u < GARDEN_SIDE; u++)
    for (let v = 0; v < GARDEN_SIDE; v++) {
      if (!isOpen(u, v, garden.level) || garden.things.some((x) => x.u === u && x.v === v)) continue;
      const here = (u + v) * GARDEN_SIDE - Math.abs(u - v);
      if (here > score) [best, score] = [[u, v], here];
    }
  return best;
}

/**
 * The learner's garden on its hill above the clouds. Water comes from the well, which then rests a while, or can be
 * fetched at once for gems that fall as the wait runs down; "Water everything" pours it over all that still grows, and
 * each thing can be watered on its own. A lesson wakes the garden each day, so harvest kinds, once grown, gather a few
 * gems to be picked; decorations make the hill beautiful, and trees bear a crop now and then. A tap picks what is ready
 * and fetches a full well; on anything else it opens what the thing is and how far it has come, with raising it a level
 * for gems, moving and putting it in the shed, and the scene points at the thing the next step is done on. The purse
 * sits on the sky, and the garden's tools wait in a dock right under it, where rewards fly up to the purse. Paths
 * lays tiles on the open land, the seed shop sells kinds and potions for gems and the rare trees for Zêr to adults, and
 * the next ring of land opens for gems once enough water has been poured. Adults may pay for decorations and tiles in
 * Zêr instead. Beauty brings animals to visit, one a day, kept in an album; rain welcomes a learner back after a week
 * away. Through the first week of learning these arrive one learning day at a time (garden-week.ts), each said once. Below the garden stand Xezo's hut, which keeps the shed, Hamo's stall, which is the seed shop, and the old apple
 * tree where Hevalo says what to do next and shows the goals, which are also under it all and only say where things stand.
 */
export function GardenPage(): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { user, client } = useAuth();
  const who = user?.id ?? 'guest';
  const number = useCallback((n: number) => numberText(n, locale), [locale]);
  const { answer, at, loading, error, reload, refresh, act, setGems, arrange } = useGarden();
  const light = useGardenLight(answer?.garden.theme ?? 'default');
  const [selected, setSelected] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  // The Shop's garden card opens the seed shop straight away (?seeds=1).
  const [params] = useSearchParams();
  const [shop, setShop] = useState(() => params.has('seeds'));
  // The stall opened for something in particular (the festival's pieces) opens on its section.
  const [shopAt, setShopAt] = useState<SeedShopSection | null>(null);
  const [shed, setShed] = useState(false);
  const [album, setAlbum] = useState(false);
  const [orchard, setOrchard] = useState(false);
  const [newroz, setNewroz] = useState(false);
  const [looks, setLooks] = useState(false);
  // Friends' visits marked read here, so their card is put away before the server's next answer says so.
  const [cameRead, setCameRead] = useState(false);
  const [tilesPay, setTilesPay] = useState<GardenPay>('gewher');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [grew, springUp] = useMoment(SPRING_MS, NONE);
  const [rain, rainOn] = useMoment(RAIN_MS, NONE);
  const [picked, burst] = useMoment(BURST_MS, NO_SIGNS);
  const [shower, rainDown] = useMoment(SHOWER_MS, false);
  // A thing just raised to a new look, which its sheet shows lifting into place; `n` restarts it on another raise.
  const [revealed, setRevealed] = useState<{ id: string; look: number; n: number } | null>(null);
  const [arriving, setArriving] = useState<GardenVisitorKey | null>(null);
  const [paths, setPaths] = useState(false);
  const [tool, setTool] = useState<PathTool>('gravel');
  const [staged, setStaged] = useState<StagedFloor>(NOTHING_STAGED);
  // Read while a stroke sweeps over squares faster than the page draws.
  const stagedNow = useRef(staged);
  const greeted = useRef(false);
  const inFlight = useRef(new Set<string>());
  // A request key per tap, kept only while the tap may not have reached the server, so trying it again pays once.
  const raiseTry = useRef<{ key: string; requestId: string } | null>(null);
  const buyTry = useRef<{ kind: GardenKey; pay: GardenPay; requestId: string } | null>(null);
  const fetchTry = useRef<string | null>(null);
  const lookTry = useRef<{ key: GardenThemeKey; pay: GardenPay; requestId: string } | null>(null);
  const tileTries = useRef(new Map<string, string>());
  const [flights, setFlights] = useState<Flights>(NO_FLIGHTS);
  const flown = useRef(0);
  const landings = useRef(new Set<number>());
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<GardenSceneHandle>(null);
  const purse = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const chips = { gem: useRef<HTMLSpanElement>(null), water: useRef<HTMLSpanElement>(null) };

  useEffect(() => {
    const pending = landings.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  // Keepsakes that arrived when the garden was opened are said once.
  useEffect(() => {
    if (!answer || greeted.current) return;
    greeted.current = true;
    const came = answer.garden.things.filter((x) => answer.arrived.includes(x.id));
    if (came.length > 0) setNote(t('garden.keepsake.arrived', { name: came.map((x) => kindNamed(t, x.kind).name).join(', ') }));
  }, [answer, t]);

  // An older server sends no floor; it reads as bare ground with nothing kept. Zêr waits for the end of the first week.
  const sent = answer?.garden ?? null;
  const garden = useMemo(
    (): MyGarden | null =>
      sent ? { ...sent, zerBuys: sent.zerBuys && hasUnlocked(sent.days, 'week'), tiles: sent.tiles ?? [], tileStock: sent.tileStock ?? noTileStock() } : null,
    [sent],
  );
  const opened = (what: GardenUnlock): boolean => hasUnlocked(garden?.days, what);
  const gems = useLanded(garden?.gewher, flights.gem?.was ?? null);
  const water = useLanded(garden?.water, flights.water?.was ?? null);
  const gemsRose = useRose(gems);
  const waterRose = useRose(water);
  // The purse's words and the dock's shrink together, never grow, where a language's words are long for their room.
  useCountFit(purse, '.garden-chip-words', `${locale}:${gems}:${water}:${garden?.zerBuys ? garden.zer : ''}`);
  const dockKey = garden ? `${locale}:${garden.days}:${garden.things.some((x) => x.u === null)}:${moving !== null || paths}` : '';
  useCountFit(dock, '.garden-dock-label', dockKey, 0.72);
  const things = useMemo(() => garden?.things ?? [], [garden]);
  const standing = useMemo(() => things.filter((x): x is GardenThingView & { u: number; v: number } => x.u !== null && x.v !== null), [things]);
  const stored = useMemo(() => things.filter((x) => x.u === null), [things]);
  // With every open square taken there is nowhere to set a thing down, so the shed and the move say so instead of waiting.
  const roomless = useMemo(
    () => garden !== null && !LANDING_ORDER.some(([u, v]) => isOpen(u, v, garden.level) && !standing.some((x) => x.u === u && x.v === v)),
    [garden, standing],
  );
  const noRoom = garden?.next ? t('garden.move.full') : t('garden.move.fullAll');
  const thing = selected ? (things.find((x) => x.id === selected) ?? null) : null;
  const drinks = standing.some((x) => x.toward !== null);
  const floor = useMemo(() => garden?.tiles ?? [], [garden]);
  const stock = useMemo(() => garden?.tileStock ?? noTileStock(), [garden]);
  const beauty = useMemo(() => (garden ? gardenBeauty(garden) : 0), [garden]);

  // Rain that welcomed the learner back falls once in this browser on its day, and is said in a line.
  const drops = garden?.rain ?? 0;
  useEffect(() => {
    if (drops <= 0) return;
    const day = localDay();
    if (rainShownOn(who, day)) return;
    rememberRain(who, day);
    setNote((n) => [n, t('garden.rain.welcome', { count: number(drops) })].filter(Boolean).join(' '));
    playLessonSound('garden-rain');
    rainDown(true);
  }, [drops, who, t, number, rainDown]);

  // What today's learning day brought is said once in this browser; the gift card says the first day's itself, and the
  // last day's is told after the lesson, so a garden that had everything before the week was counted is told nothing.
  const days = garden?.woke ? (garden.days ?? 0) : 0;
  useEffect(() => {
    if (days < 2 || days >= GARDEN_WEEK_DAYS || days <= toldDay(who)) return;
    rememberTold(who, days);
    setNote((n) => [n, ...newOnDay(t, days, number)].filter(Boolean).join(' '));
  }, [days, who, t, number]);

  // An animal newly met since this browser last greeted one comes today, fading in, and is greeted once; animals come
  // from the visitors' day of the first week.
  const visiting = opened('visitors');
  const met = visiting ? visitorsMet(beauty) : [];
  const newest = met[met.length - 1] ?? null;
  const shown = garden !== null;
  // Greeting waits until the animal's picture is painted, so the first one seen is the one greeted.
  const painted = newest !== null && isPainted(visitorPictureOf(newest));
  useEffect(() => {
    if (!shown || !newest || !painted || met.length <= greetedCount(who)) return;
    rememberGreeted(who, met.length);
    setArriving(newest);
    setNote((n) => [n, visitorCame(t, newest)].filter(Boolean).join(' '));
    // Heard as it fades in rather than over the page opening.
    window.setTimeout(() => playLessonSound('garden-visitor'), 300);
  }, [shown, newest, painted, met.length, who, t]);

  const visitor = useMemo((): SceneVisitor | null => {
    if (!garden || !visiting) return null;
    const kind = visitorOn(beauty, localDay(), arriving);
    const square = kind && visitorSquare(garden);
    return kind && square ? { kind, u: square[0], v: square[1], label: t('garden.visitor.here', { name: visitorLabel(t, kind) }), arriving: kind === arriving } : null;
  }, [garden, visiting, beauty, arriving, t]);

  // A note on the picture says what was just done, then makes way for the garden and its next step.
  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), NOTE_MS);
    return () => window.clearTimeout(id);
  }, [note]);
  useEffect(() => {
    if (!failed) return;
    const id = window.setTimeout(() => setFailed(null), FAILED_MS);
    return () => window.clearTimeout(id);
  }, [failed]);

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
      if (res.grew.length > 0) playLessonSound('tree-grow');
    },
    [springUp, t],
  );

  /**
   * Runs an action unless the same one is still on its way, or another spend is; a refusal is said in the garden's own
   * words where `words` has them, after the garden is read again so what it shows is the server's.
   */
  const run = useCallback(
    async (key: string, action: GardenAction, body?: Record<string, unknown>, words?: (code: string | null, fresh: MyGarden | null) => string | null): Promise<GardenResult | null> => {
      const going = inFlight.current;
      if (going.has(key) || (SPENDS.test(key) && [...going].some((k) => SPENDS.test(k)))) return null;
      going.add(key);
      setBusy(key);
      setFailed(null);
      const res = await act(action, body);
      going.delete(key);
      if (!res.ok) {
        const fresh = res.unsure ? null : await refresh();
        setFailed(words?.(res.code, fresh?.garden ?? null) ?? res.error);
      }
      setBusy((b) => (b === key ? null : b));
      return res;
    },
    [act, refresh],
  );

  /**
   * Sends `count` rewards flying on a short arc from a thing in the scene to their chip in the purse, which holds what it
   * had (`was`, or what an earlier flight still on its way left it holding) until the last lands. Nothing flies where the
   * reader asked for less motion; the number then simply changes.
   */
  const fly = (kind: keyof Flights, from: string, was: number, count: number) => {
    const box = stage.current?.getBoundingClientRect();
    const start = scene.current?.thingRect(from);
    const chip = chips[kind].current;
    const end = (chip?.querySelector('.currency-icon') ?? chip)?.getBoundingClientRect();
    if (!playsMotion() || !box || !start || !end || start.width === 0) return;
    const n = ++flown.current;
    const flight: Flight = {
      n,
      count,
      from: [start.left + start.width / 2 - box.left, start.top + start.height * 0.3 - box.top],
      to: [end.left + end.width / 2 - box.left, end.top + end.height / 2 - box.top],
      was,
    };
    setFlights((f) => ({ ...f, [kind]: { ...flight, was: f[kind]?.was ?? was } }));
    const timer = window.setTimeout(() => {
      landings.current.delete(timer);
      setFlights((f) => (f[kind]?.n === n ? { ...f, [kind]: null } : f));
    }, FLY_MS + (count - 1) * FLY_GAP_MS);
    landings.current.add(timer);
  };

  const pour = async (id?: string) => {
    if (!garden) return;
    playLessonSound('tree-water');
    rainOn(new Set(id ? [id] : standing.filter((x) => x.toward !== null).map((x) => x.id)));
    const res = await run(id ? `water:${id}` : 'water', 'water', id ? { id, count: garden.water } : { count: garden.water });
    if (res?.ok) tell(res.answer, res.answer.poured > 0 ? [t('garden.poured', { count: number(res.answer.poured) })] : []);
  };

  /**
   * Fetches the well's water, or fetches it at once for `pay`, the gems shown while it rests: the server takes no more
   * than that, and a fetch tried again after its answer was lost keeps its key, so it is paid once.
   */
  const fetchWell = async (well: GardenWell, pay?: number) => {
    const key = fetchTry.current ?? requestId();
    fetchTry.current = key;
    const res = await run('fetch', 'fetch', pay === undefined ? { requestId: key } : { requestId: key, pay }, (code, fresh) => {
      if (code === 'GARDEN_HURRY_PRICE') return t('garden.well.priceChanged');
      if (code === 'GARDEN_WELL_RESTING') return t('garden.well.resting');
      if (code === 'GARDEN_WATER_FULL') return t('garden.well.storeFull');
      if (code === 'INSUFFICIENT_FUNDS') return t('garden.shop.short', { count: number(Math.max(1, (fresh?.well?.hurry ?? pay ?? 0) - (fresh?.gewher ?? 0))) });
      return null;
    });
    if (!res) return;
    if (!res.ok) {
      if (!res.unsure) fetchTry.current = null;
      return;
    }
    fetchTry.current = null;
    playLessonSound('tree-water');
    tell(res.answer, [t('garden.well.fetched', { count: number(res.answer.water) })]);
    springUp(new Set([well.id]));
    if (res.answer.water > 0) fly('water', well.id, res.answer.garden.water - res.answer.water, 3);
  };

  // A well that has finished resting is read again from the server, which says it is full.
  const wellFull = useCallback(() => void refresh(), [refresh]);

  const pick = async (id: string) => {
    const res = await run(`harvest:${id}`, 'harvest', { id });
    if (!res?.ok) return;
    const done = res.answer;
    playLessonSound('reward');
    burst(new Map([[id, done.gewher > 0 ? 'gem' : 'gift']]));
    if (done.gewher > 0) fly('gem', id, done.garden.gewher - done.gewher, Math.min(5, Math.max(3, done.gewher)));
    // What was paid reads as one short sentence, so a gift or a word about tomorrow follows it cleanly.
    const amounts: string[] = [];
    if (done.gewher > 0) amounts.push(t(done.gewher === 1 ? 'garden.harvested.one' : 'garden.harvested', { count: number(done.gewher) }));
    if (done.zer > 0) amounts.push(t('garden.harvested.zer', { count: number(done.zer) }));
    const paid = amounts.length > 0 ? [`${amounts.join(' · ')}.`] : [];
    if (done.bagGift) paid.push(t('garden.harvested.gift', { name: done.bagGift.name }));
    if (done.cropLater) paid.push(t('garden.cropLater'));
    tell(done, paid.length > 0 ? paid : [t('garden.picked')]);
    if (!done.garden.things.some((x) => x.id === id)) setSelected(null);
  };

  /** Buys a kind with gems, or with Zêr where `pay` asks it and the kind may be paid that way. */
  const buy = async (kind: GardenKey, pay: GardenPay = 'gewher') => {
    const insteadZer = pay === 'zer' ? zerPriceOf(kind) : null;
    const price = insteadZer ?? GARDEN_KINDS[kind].price;
    const zer = insteadZer !== null || GARDEN_KINDS[kind].currency === 'zer';
    // A seed bought again after the answer was lost on the way keeps its key, so it is paid once.
    const key = buyTry.current?.kind === kind && buyTry.current.pay === pay ? buyTry.current.requestId : requestId();
    buyTry.current = { kind, pay, requestId: key };
    const body = insteadZer !== null ? { kind, requestId: key, pay } : { kind, requestId: key };
    const res = await run(insteadZer !== null ? `buy:${kind}:zer` : `buy:${kind}`, 'buy', body, (code, fresh) => {
      if (code === 'GARDEN_ENOUGH') return t('garden.shop.enough');
      if (code === 'GARDEN_GEMS_ONLY') return t('garden.shop.gemsOnly');
      if (code !== 'INSUFFICIENT_FUNDS') return null;
      const short = Math.max(1, price - ((zer ? fresh?.zer : fresh?.gewher) ?? 0));
      return zer ? t('garden.shop.shortZer', { count: number(short) }) : t('garden.shop.short', { count: number(short) });
    });
    if (!res) return;
    if (!res.ok) {
      if (!res.unsure) buyTry.current = null;
      return;
    }
    buyTry.current = null;
    playLessonSound('tree-plant');
    setShop(false);
    const done = res.answer;
    setNote(done.placed && done.garden.things.find((x) => x.id === done.placed)?.u === null ? t('garden.shop.toShed', { name: kindNamed(t, kind).name }) : t('garden.shop.bought', { name: kindNamed(t, kind).name }));
  };

  /** Puts on a look the learner already has. */
  const wearLook = async (key: GardenThemeKey) => {
    const res = await run(`theme:${key}`, 'theme', { theme: key });
    if (!res?.ok) return;
    playLessonSound('tree-touch');
    setLooks(false);
    setNote(t('garden.looks.on', { name: lookName(t, key) }));
  };

  /** Buys a look, which goes on at once; one bought again after its answer was lost keeps its key, so it is paid once. */
  const buyLook = async (key: GardenThemeKey, pay: GardenPay) => {
    const id = lookTry.current?.key === key && lookTry.current.pay === pay ? lookTry.current.requestId : requestId();
    lookTry.current = { key, pay, requestId: id };
    const price = pay === 'zer' ? (themeZerPrice(key) ?? 0) : GARDEN_THEME_KINDS[key].gewher;
    const res = await run(pay === 'zer' ? `buyTheme:${key}:zer` : `buyTheme:${key}`, 'theme/buy', { theme: key, requestId: id, pay }, (code, fresh) => {
      if (code !== 'INSUFFICIENT_FUNDS') return null;
      const short = Math.max(1, price - ((pay === 'zer' ? fresh?.zer : fresh?.gewher) ?? 0));
      return t(pay === 'zer' ? 'garden.shop.shortZer' : 'garden.shop.short', { count: number(short) });
    });
    if (!res) return;
    if (!res.ok) {
      if (!res.unsure) lookTry.current = null;
      return;
    }
    lookTry.current = null;
    playLessonSound('reward');
    haptic('celebrate');
    setLooks(false);
    setNote(t('garden.looks.bought', { name: lookName(t, key) }));
  };

  /** Plants the gift flower chosen; it springs up where it lands, or goes to the shed when the hill has no room. */
  const plantGift = async (kind: GiftFlower) => {
    const res = await run(`gift:${kind}`, 'gift', { kind }, (code) => (code === 'GARDEN_NO_GIFT' ? t('garden.gift.gone') : null));
    if (!res?.ok) return;
    const done = res.answer;
    playLessonSound('tree-plant');
    haptic('celebrate');
    const name = kindNamed(t, kind).name;
    const landed = done.placed ? done.garden.things.find((x) => x.id === done.placed) : undefined;
    if (landed && landed.u !== null) springUp(new Set([landed.id]));
    setNote(landed && landed.u === null ? t('garden.shop.toShed', { name }) : t('garden.gift.planted', { name }));
  };

  /** Puts friends' visits away and tells the server they were read; a failure only shows them again next time. */
  const readVisits = () => {
    setCameRead(true);
    void client.post('/me/garden/visits/seen');
  };

  /** Raises a thing a level; a step that brings a new look shows it lifting into place in the thing's sheet. */
  const raise = async (x: GardenThingView) => {
    const step = x.raise;
    if (!step) return;
    const tap = `${x.id}:${x.level}`;
    const key = raiseTry.current?.key === tap ? raiseTry.current.requestId : requestId();
    raiseTry.current = { key: tap, requestId: key };
    const res = await run(`raise:${x.id}`, 'raise', { id: x.id, requestId: key }, (code, fresh) => {
      if (code === 'GARDEN_GROWING') return t('garden.raise.growing');
      if (code === 'GARDEN_AT_TOP') return t('garden.raise.top');
      if (code === 'GARDEN_KEEPSAKE') return t('garden.raise.keepsake');
      if (code === 'INSUFFICIENT_FUNDS') return t('garden.shop.short', { count: number(Math.max(1, step.gewher - (fresh?.gewher ?? 0))) });
      return null;
    });
    if (!res) return;
    if (!res.ok) {
      if (!res.unsure) raiseTry.current = null;
      return;
    }
    raiseTry.current = null;
    const after = res.answer.garden.things.find((y) => y.id === x.id);
    if (!after) return;
    const look = lookOf(x.kind, after.level);
    const name = kindNamed(t, x.kind).name;
    if (look > lookOf(x.kind, x.level)) {
      playLessonSound('garden-look');
      setRevealed((r) => ({ id: x.id, look, n: (r?.n ?? 0) + 1 }));
      setNote(t('garden.raise.reveal', { name, look: number(look), looks: number(lookOf(x.kind, topLevelOf(x.kind))) }));
    } else {
      playLessonSound('garden-raise');
      setNote(t('garden.raise.done', { name, level: number(after.level) }));
    }
  };

  const moveTo = async (u: number | null, v: number | null) => {
    if (!moving) return;
    const id = moving;
    const res = await run(`move:${id}`, 'move', { id, u, v });
    setMoving(null);
    if (res?.ok) setNote(null);
  };

  /** A thing carried to a free square: shown there at once, and put back if the server says no. */
  const dropTo = async (id: string, u: number, v: number) => {
    if (!garden) return;
    const before = garden.things;
    arrange(before.map((x) => (x.id === id ? { ...x, u, v } : x)));
    // Heard as it touches down, a moment after it is let go, or at once where nothing glides.
    window.setTimeout(() => playLessonSound('tree-plant'), prefersReducedMotion() ? 0 : LAND_MS);
    setNote(null);
    const res = await run(`move:${id}`, 'move', { id, u, v });
    if (!res?.ok) arrange(before);
  };

  /** A thing carried or chosen for a square something else stands on: it stays, and says why, softly. */
  const refuse = (id: string, u: number, v: number) => {
    const mover = things.find((x) => x.id === id);
    const other = things.find((x) => x.u === u && x.v === v && x.id !== id);
    playLessonSound('tree-refuse');
    haptic('wrong');
    if (mover && other) setNote(t('garden.move.refused', { name: kindNamed(t, mover.kind).name, other: kindNamed(t, other.kind).name }));
  };

  const toShed = async (x: GardenThingView) => {
    const res = await run(`move:${x.id}`, 'move', { id: x.id, u: null, v: null });
    if (!res?.ok) return;
    setSelected(null);
    setNote(t('garden.shed.put', { name: kindNamed(t, x.kind).name }));
  };

  const openLand = async () => {
    const res = await run('open', 'open');
    if (res?.ok) {
      playLessonSound('tree-plant');
      setNote(t('garden.land.opened'));
    }
  };

  /** Paths opens with the tile there are most of kept, else the cheapest, and nothing staged. */
  const startPaths = () => {
    setSelected(null);
    setMoving(null);
    setNote(null);
    setFailed(null);
    stagedNow.current = NOTHING_STAGED;
    setStaged(NOTHING_STAGED);
    const kept = [...GARDEN_TILE_KEYS].sort((a, b) => (stock[b] ?? 0) - (stock[a] ?? 0))[0]!;
    setTool((stock[kept] ?? 0) > 0 ? kept : 'gravel');
    setPaths(true);
  };
  // The Paths button sits under the picture, so once the tray is drawn the picture is brought up whole: above the docked
  // tray on a narrow window, beside it on a wide one.
  useEffect(() => {
    if (!paths) return;
    stage.current?.scrollIntoView?.({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [paths]);

  const leavePaths = () => {
    stagedNow.current = NOTHING_STAGED;
    setStaged(NOTHING_STAGED);
    setPaths(false);
  };

  /** A square tapped or swept over in Paths: set with the tool, or back as laid on a second tap, and heard. */
  const paint = (u: number, v: number, again: boolean) => {
    if (!garden || busy === 'tiles') return;
    const was = stagedNow.current;
    const next = stageSquare(floor, was, u, v, tool, again);
    const key = squareKey(u, v);
    if (was.get(key) === next.get(key) && was.has(key) === next.has(key)) return;
    stagedNow.current = next;
    setStaged(next);
    const shown = next.has(key) ? next.get(key) : (tileAt(floor, u, v)?.kind ?? null);
    playLessonSound(shown ? 'garden-tile' : 'garden-lift');
  };

  const change = useMemo(() => stagedChange(staged), [staged]);
  const laid = useMemo(() => (garden && staged.size > 0 ? changeFloor({ tiles: floor, stock }, garden.level, change) : null), [garden, floor, stock, staged, change]);
  const layCost = laid && typeof laid === 'object' ? laid.gewher : 0;

  /**
   * Lays what is staged, in as many requests as the server takes, each paid once however often it is tried, in gems or,
   * for an adult who chooses it, in Zêr.
   */
  const layTiles = async (pay: GardenPay = 'gewher') => {
    if (!garden || staged.size === 0) return;
    setTilesPay(pay);
    for (const batch of changeBatches(change)) {
      const tap = `${pay}:${JSON.stringify(batch)}`;
      const key = tileTries.current.get(tap) ?? requestId();
      tileTries.current.set(tap, key);
      const body = { requestId: key, lay: batch.lay, lift: batch.lift, ...(pay === 'zer' ? { pay } : {}) };
      const res = await run('tiles', 'tiles', body, (code, fresh) => {
        if (code !== 'INSUFFICIENT_FUNDS') return t('garden.paths.failed');
        const cost = fresh ? changeFloor({ tiles: fresh.tiles ?? [], stock: fresh.tileStock ?? noTileStock() }, fresh.level, batch) : null;
        const gems = cost && typeof cost === 'object' ? cost.gewher : layCost;
        if (pay === 'zer') return t('garden.shop.shortZer', { count: number(Math.max(1, zerForGems(gems) - (fresh?.zer ?? 0))) });
        return t('garden.shop.short', { count: number(Math.max(1, gems - (fresh?.gewher ?? 0))) });
      });
      if (!res) return;
      if (!res.ok) {
        if (res.unsure) return;
        tileTries.current.delete(tap);
        // Too few gems keeps the change to trim; anything else the server would not lay is let go.
        if (res.code !== 'INSUFFICIENT_FUNDS') {
          stagedNow.current = NOTHING_STAGED;
          setStaged(NOTHING_STAGED);
        }
        return;
      }
      tileTries.current.delete(tap);
    }
    stagedNow.current = NOTHING_STAGED;
    setStaged(NOTHING_STAGED);
    playLessonSound('garden-tile');
    setNote(t('garden.paths.saved'));
  };

  // One's own garden is "your garden", in Kurdish in every language, with what it means above it; in Kurdish, where it
  // needs no translating, the line above simply says garden.
  const { name, meaning } = gardenName(t);
  const eyebrow = meaning ?? t('garden.profile.title');
  const header = (
    <div className="page-header">
      <span className="eyebrow">{eyebrow}</span>
      <h1 className="page-title">{name}</h1>
      <p className="page-sub">{t('garden.sub')}</p>
    </div>
  );

  if (error && !garden)
    return (
      <div className="container garden-page">
        {header}
        <ErrorState message={error} onRetry={reload} />
      </div>
    );
  if (!garden)
    return (
      <div className="container garden-page" aria-busy={loading}>
        {header}
        <Skeleton w="100%" h={420} radius="var(--r-xl)" />
      </div>
    );

  const label = (x: SceneThing): string => {
    const view = things.find((y) => y.id === x.id);
    const state = view ? stageWords(t, view) : null;
    return [kindLabel(t, x.kind), state].filter(Boolean).join(', ');
  };
  const movingThing = moving ? things.find((x) => x.id === moving) : null;
  const step = gardenNextStep(garden);
  // A garden not yet woken today says so, and the step line then leaves "finish a lesson" to it rather than saying it twice.
  const asleep = garden.woke === false;
  // Before everything can be watered at once, watering is a tap on each plant.
  const stepKey = (s: Exclude<GardenStep, 'fetch'>): MessageKey => (s === 'pour' && !opened('pourAll') ? 'garden.pour.tap' : STEP_WORDS[s]);
  // While the well fills or gems are saved, as when nothing else waits, a lesson is the way on.
  const leads = step === 'learn' || step === 'wait' || step === 'save';
  /** The gems held and the gems the next land asks, for the line that says to save them. */
  const saved = { have: number(garden.gewher), need: number(garden.next?.price ?? 0) };
  const stepWords = step === 'fetch' || step === 'gift' || (asleep && leads) ? null : stepKey(step);
  const well = garden.well;
  const wellThing = well ? (things.find((x) => x.id === well.id) ?? null) : null;
  const sheetOpen = (thing !== null && !moving) || shop || shed || album || orchard || looks || newroz;
  // Hevalo says the next step even while the well's card would say it, since the card is not in the sheet.
  const hevaloSays = step === 'fetch' ? (well ? t('garden.step.fetch', { count: number(well.drops) }) : null) : t(stepKey(step), saved);
  /**
   * A place below the garden tapped: the hut opens the shed, the stall the seed shop, the apple tree Hevalo's goals and
   * the Newroz fire the festival.
   */
  const visit = (place: GardenMeadowSpot) => {
    playLessonSound('tree-touch');
    setSelected(null);
    if (place === 'hut') setShed(true);
    else if (place === 'market') setShop(true);
    else if (place === 'fire') setNewroz(true);
    else setOrchard(true);
  };
  const festival = garden.festival ?? null;
  const shownFloor = paths ? stagedTiles(floor, staged) : floor;
  const giftBusy = busy?.startsWith('gift:') ? (busy.slice(5) as GiftFlower) : null;
  // The thing the next step is done on, pointed at in the scene while nothing else is going on over it.
  const target = sheetOpen || moving || paths ? null : gardenStepThing(garden, step, !opened('pourAll'));

  return (
    <div className={`container garden-page${paths ? ' is-paths' : ''}`}>
      {header}

      <div ref={stage} className="garden-stage">
        <div ref={purse} className="garden-purse" role="group" aria-label={t('garden.purse')}>
          <span ref={chips.water} className={`garden-chip is-water${waterRose ? ' is-rising' : ''}`}>
            <WaterIcon size={16} />
            <span className="garden-chip-words">{t('garden.water', { count: number(water ?? 0) })}</span>
          </span>
          <span ref={chips.gem} className={`garden-chip${gemsRose ? ' is-rising' : ''}`}>
            <GemIcon size={16} />
            <span className="garden-chip-words">{t('garden.gems', { count: number(gems ?? 0) })}</span>
          </span>
          {garden.zerBuys && (
            <span className="garden-chip">
              <CoinIcon size={16} />
              <span className="garden-chip-words">{t('garden.zer', { count: number(garden.zer) })}</span>
            </span>
          )}
        </div>

        <GardenScene
          level={garden.level}
          theme={garden.theme ?? 'default'}
          things={standing}
          label={t('garden.scene')}
          selected={selected}
          grew={grew}
          rain={rain}
          onThing={(id) => {
            const view = things.find((x) => x.id === id);
            const tap = view ? gardenTap(garden, view) : 'open';
            if (tap === 'pick') void pick(id);
            else if (tap === 'fetch' && well) void fetchWell(well);
            else {
              playLessonSound('tree-touch');
              setSelected(id);
              setRevealed(null);
              // What was said about something else stays out of this thing's card.
              setNote(null);
            }
          }}
          onLift={() => playLessonSound('tree-touch')}
          onOver={() => playLessonSound('tree-step')}
          onDrop={opened('move') ? (id, u, v) => void dropTo(id, u, v) : undefined}
          onRefuse={refuse}
          onDropClosed={() => {
            playLessonSound('tree-refuse');
            haptic('wrong');
            setNote(t('garden.move.closed'));
          }}
          onSquare={moving ? (u, v) => void moveTo(u, v) : undefined}
          moving={moving}
          thingLabel={label}
          squareLabel={(u, v) => {
            const there = standing.find((x) => x.u === u && x.v === v && x.id !== moving);
            return there ? t('garden.move.taken', { name: kindNamed(t, there.kind).name }) : t('garden.move.here', { row: number(v + 1), column: number(u + 1) });
          }}
          tiles={shownFloor}
          onPaint={paths ? paint : undefined}
          onPaintClosed={() => {
            haptic('wrong');
            setFailed(t('garden.paths.closed'));
          }}
          paintLabel={(u, v) => {
            const tile = tileAt(shownFloor, u, v);
            return t('garden.paths.square', { row: number(v + 1), column: number(u + 1), floor: tile ? tileName(t, tile.kind) : t('garden.paths.grass') });
          }}
          visitor={visitor}
          onVisitor={() => visitor && setNote(visitor.label)}
          onPlace={visit}
          placeLabel={(place) => t(PLACE_WORDS[place])}
          fire={festival?.stage ?? null}
          light={light}
          shower={shower}
          pointAt={target}
          critters
          quiet={sheetOpen || moving !== null || paths || busy !== null}
          handle={scene}
        />
        {flights.gem && <GardenFlight flight={flights.gem} kind="gem" />}
        {flights.water && <GardenFlight flight={flights.water} kind="water" />}
        {/* What was just done, said on the picture where it happened, so it is seen without scrolling. */}
        {note && !sheetOpen && (
          <p key={note} className="garden-note" role="status">
            {note}
          </p>
        )}
        {failed && !sheetOpen && (
          <p key={failed} className="garden-failed" role="alert">
            {failed}
          </p>
        )}
      </div>

      {!moving && !paths && (
        <div ref={dock} className="garden-dock">
          {opened('pourAll') && (
            <DockButton
              icon={<WaterIcon size={26} />}
              label={t('garden.dock.water')}
              badge={number(water ?? 0)}
              next={step === 'pour'}
              aria-label={t('garden.pour')}
              busy={busy === 'water'}
              disabled={garden.water === 0 || !drinks}
              whyDisabled={garden.water === 0 ? t('garden.pour.none') : t('garden.pour.nothing')}
              onClick={() => void pour()}
            />
          )}
          <DockButton icon={<ShopIcon size={26} />} label={t('garden.shop')} next={step === 'plant'} onClick={() => setShop(true)} />
          {opened('paths') && <DockButton icon={<TilesIcon size={26} />} label={t('garden.paths')} onClick={startPaths} />}
          {visiting && <DockButton icon={<StarIcon size={26} />} label={t('garden.album')} onClick={() => setAlbum(true)} />}
          {opened('week') && <DockButton icon={<PaletteIcon size={26} />} label={t('garden.looks')} onClick={() => setLooks(true)} />}
          {stored.length > 0 && (
            <DockButton
              icon={<HomeIcon size={26} />}
              label={t('garden.shed.title')}
              badge={number(stored.length)}
              aria-label={t('garden.shed', { count: number(stored.length) })}
              onClick={() => setShed(true)}
            />
          )}
        </div>
      )}

      {moving && movingThing && (
        <div className="garden-moving" role="status">
          <span>{roomless ? noRoom : t('garden.move.hint', { name: kindNamed(t, movingThing.kind).name })}</span>
          <Button variant="ghost" size="sm" onClick={() => setMoving(null)}>
            {t('common.cancel')}
          </Button>
        </div>
      )}

      {!moving && !paths && !note && !failed && (
        <>
          {asleep && (
            <p className="garden-step garden-woke">
              {t('garden.woke.not')}{' '}
              <Link to="/app/learn" className="reach-line">
                {t('garden.step.learnGo')}
              </Link>
            </p>
          )}
          {stepWords && (
            <p className="garden-step">
              {t(stepWords, saved)}
              {leads && (
                <>
                  {' '}
                  <Link to="/app/learn" className="reach-line">
                    {t('garden.step.learnGo')}
                  </Link>
                </>
              )}
            </p>
          )}
        </>
      )}

      {paths && (
        <GardenPaths
          tool={tool}
          stock={laid && typeof laid === 'object' ? laid.floor.stock : stock}
          lays={change.lay.length}
          lifts={change.lift.length}
          cost={layCost}
          gewher={garden.gewher}
          zer={garden.zerBuys ? garden.zer : null}
          busy={busy === 'tiles'}
          paying={tilesPay}
          number={number}
          onTool={setTool}
          onConfirm={(pay) => void layTiles(pay)}
          onCancel={() => {
            stagedNow.current = NOTHING_STAGED;
            setStaged(NOTHING_STAGED);
            setFailed(null);
          }}
          onLeave={leavePaths}
        />
      )}

      {!moving && !paths && garden.gift && <GardenGift busy={giftBusy} onChoose={(kind) => void plantGift(kind)} />}
      {!moving && !paths && !cameRead && garden.visits && garden.visits.length > 0 && <GardenCameBy visits={garden.visits} onRead={readVisits} />}

      {!moving && !paths && well && wellThing && (
        <WellCard
          well={well}
          level={wellThing.level}
          at={at}
          gewher={garden.gewher}
          busy={busy === 'fetch'}
          number={number}
          onFetch={(pay) => void fetchWell(well, pay)}
          onFull={wellFull}
          onOpen={() => {
            playLessonSound('tree-touch');
            setSelected(well.id);
            setRevealed(null);
            setNote(null);
          }}
        />
      )}

      {!paths &&
        (garden.next ? (
          <section className="garden-land" aria-labelledby="garden-land-title">
            <div>
              <h2 id="garden-land-title" className="garden-land-title">
                {t('garden.land.title')}
              </h2>
              <p className="garden-land-sub">
                {garden.next.dropsLeft > 0 ? t('garden.land.drops', { count: number(garden.next.dropsLeft) }) : t('garden.land.sub')}
              </p>
            </div>
            <Button
              variant="secondary"
              className={step === 'land' ? 'is-next' : undefined}
              busy={busy === 'open'}
              disabled={garden.next.dropsLeft > 0 || garden.gewher < garden.next.price}
              whyDisabled={
                garden.next.dropsLeft > 0 ? t('garden.land.drops', { count: number(garden.next.dropsLeft) }) : t('garden.shop.short', { count: number(garden.next.price - garden.gewher) })
              }
              onClick={() => void openLand()}
            >
              <GemIcon size={18} />
              {t('garden.land.price', { count: number(garden.next.price) })}
            </Button>
          </section>
        ) : (
          <p className="garden-land-all">{t('garden.land.all')}</p>
        ))}

      {!paths && <GardenGoals garden={garden} number={number} />}

      <Sheet open={thing !== null && !moving} onClose={() => setSelected(null)} label={thing ? kindLabel(t, thing.kind) : ''}>
        {thing && (
          <ThingDetail
            key={thing.id}
            thing={thing}
            water={garden.water}
            gewher={garden.gewher}
            busy={busy}
            number={number}
            note={note}
            failed={failed}
            reveal={revealed?.id === thing.id ? revealed : null}
            well={well && well.id === thing.id ? well : null}
            at={at}
            onFetch={(pay) => well && void fetchWell(well, pay)}
            onWater={() => void pour(thing.id)}
            bursts={picked.get(thing.id) ?? null}
            onPick={() => void pick(thing.id)}
            onRaise={() => void raise(thing)}
            onMove={
              opened('move')
                ? () => {
                    setMoving(thing.id);
                    setSelected(null);
                  }
                : undefined
            }
            onShed={opened('shed') ? () => void toShed(thing) : undefined}
          />
        )}
      </Sheet>

      <Sheet open={shed} onClose={() => setShed(false)} label={t('garden.shed.title')}>
        <div className="garden-sheet">
          <h2 className="garden-sheet-title">{t('garden.shed.title')}</h2>
          <Keeper who="xezo">
            <p className="garden-sheet-sub">{stored.length === 0 ? t('garden.shed.empty') : roomless ? noRoom : t('garden.shed.sub')}</p>
          </Keeper>
          <ul className="garden-shed">
            {stored.map((x) => (
              <li key={x.id}>
                <img src={pictureUrl(cardPictureOf(x.kind, x.stage, x.ready, x.level))} alt="" className="garden-shed-picture" />
                <span className="garden-shed-name">{kindLabel(t, x.kind)}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={roomless}
                  whyDisabled={roomless ? noRoom : null}
                  onClick={() => {
                    setShed(false);
                    setMoving(x.id);
                  }}
                >
                  {t('garden.place')}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>

      <Sheet
        open={shop}
        onClose={() => {
          setShop(false);
          setShopAt(null);
        }}
        label={t('garden.shop.title')}
        className="garden-shop-sheet"
      >
        <SeedShop garden={garden} busy={busy} failed={failed} number={number} opening={shopAt} onBuy={(kind, pay) => void buy(kind, pay)} onGems={setGems} />
      </Sheet>

      <Sheet open={orchard} onClose={() => setOrchard(false)} label={t('garden.orchard.title')}>
        <div className="garden-sheet garden-orchard">
          <h2 className="garden-sheet-title">{t('garden.orchard.title')}</h2>
          <Keeper who="hevalo">
            {asleep && <p className="garden-sheet-sub">{t('garden.woke.not')}</p>}
            {hevaloSays && !(asleep && leads) && <p className="garden-sheet-sub">{hevaloSays}</p>}
          </Keeper>
          <GardenGoals garden={garden} number={number} />
        </div>
      </Sheet>

      <Sheet open={newroz && festival !== null} onClose={() => setNewroz(false)} label={t('garden.newroz.title')}>
        {festival && (
          <GardenNewroz
            garden={garden}
            festival={festival}
            number={number}
            onStall={() => {
              setNewroz(false);
              setShopAt('decor');
              setShop(true);
            }}
          />
        )}
      </Sheet>

      <Sheet open={looks} onClose={() => setLooks(false)} label={t('garden.looks.title')}>
        <GardenLooks
          garden={garden}
          things={standing}
          tiles={floor}
          busy={busy}
          failed={failed}
          number={number}
          onUse={(key) => void wearLook(key)}
          onBuy={(key, pay) => void buyLook(key, pay)}
        />
      </Sheet>

      <Sheet open={album} onClose={() => setAlbum(false)} label={t('garden.album.title')}>
        <GardenAlbum beauty={beauty} number={number} />
      </Sheet>
    </div>
  );
}

/**
 * One of the dock's round buttons under the garden: an icon in a circle, a count on it where it has one, a short word
 * under it; `next` gives it a soft glow when it is the way to the next step.
 */
function DockButton({
  icon,
  label,
  badge,
  next = false,
  ...rest
}: { icon: React.ReactNode; label: string; badge?: string; next?: boolean } & Omit<React.ComponentProps<typeof Button>, 'children' | 'variant' | 'className'>): React.JSX.Element {
  return (
    <Button variant="ghost" className={`garden-dock-button${next ? ' is-next' : ''}`} {...rest}>
      <span className="garden-dock-icon">
        {icon}
        {badge !== undefined && (
          <span className="garden-dock-badge" aria-hidden="true">
            {badge}
          </span>
        )}
      </span>
      <span className="garden-dock-label">{label}</span>
    </Button>
  );
}

/** Gems or drops flying from the garden up to the purse on a short arc, one after another, fanned out as they set off. */
function GardenFlight({ flight, kind }: { flight: Flight; kind: keyof Flights }): React.JSX.Element {
  const [x, y] = flight.from;
  const [tx, ty] = flight.to;
  return (
    <span className="garden-flight" aria-hidden="true">
      {Array.from({ length: flight.count }, (_, i) => {
        const fan = (i - (flight.count - 1) / 2) * 12;
        const style = { left: x + fan, top: y, '--dx': `${tx - x - fan}px`, '--dy': `${ty - y}px`, '--delay': `${i * FLY_GAP_MS}ms`, '--fly': `${FLY_MS}ms` };
        return (
          <span key={`${flight.n}-${i}`} className="garden-fly" style={style as React.CSSProperties}>
            <span className="garden-fly-up">{kind === 'gem' ? <GemIcon size={18} /> : <WaterIcon size={18} />}</span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * Shows its child while `open`, and when it closes keeps what it last showed a moment longer, folding its height away so
 * the sheet around it shrinks smoothly rather than jumping.
 */
function Folding({ open, children }: { open: boolean; children: React.ReactNode }): React.JSX.Element | null {
  const [was, setWas] = useState(open);
  const [folding, setFolding] = useState(false);
  const held = useRef(children);
  if (open) held.current = children;
  if (was !== open) {
    setWas(open);
    setFolding(!open && !prefersReducedMotion());
  }
  useEffect(() => {
    if (!folding) return;
    const done = setTimeout(() => setFolding(false), FOLD_MS);
    return () => clearTimeout(done);
  }, [folding]);
  if (!open && !folding) return null;
  return (
    <div className={`garden-fold${folding ? ' is-folding' : ''}`} inert={folding}>
      {held.current}
    </div>
  );
}

/** What raising a thing a level adds, in a line: gems a day or a well's drops a fetch, or a finer look, and what else it brings. */
function raiseWords(t: ReturnType<typeof useT>, thing: GardenThingView, number: (n: number) => string): string {
  const step = thing.raise!;
  const one = step.more === 1;
  const adds =
    step.of === 'gewher'
      ? one
        ? t('garden.raise.gewher.one')
        : t('garden.raise.gewher', { count: number(step.more) })
      : step.of === 'water'
        ? one
          ? t('garden.raise.water.one')
          : t('garden.raise.water', { count: number(step.more) })
        : t('garden.raise.look');
  const more = [
    step.looks ? t('garden.raise.newLook') : null,
    step.rest ? t('garden.raise.rest', { time: restWords(t, step.rest, number) }) : null,
    step.reach === 'corners' ? t('garden.raise.corners') : step.reach === 'twice' ? t('garden.raise.twice') : null,
  ];
  return [adds, ...more].filter(Boolean).join(' ');
}

/** What a thing is, how far it has come, and what can be done with it now. */
function ThingDetail({
  thing,
  water,
  gewher,
  busy,
  number,
  note,
  failed,
  reveal,
  bursts,
  well,
  at,
  onFetch,
  onWater,
  onPick,
  onRaise,
  onMove,
  onShed,
}: {
  thing: GardenThingView;
  water: number;
  gewher: number;
  busy: string | null;
  number: (n: number) => string;
  /** what the last action said, here where the eye is rather than behind the sheet */
  note: string | null;
  failed: string | null;
  /** a new look this thing has just been raised to, which lifts into place */
  reveal: { look: number; n: number } | null;
  /** the sign a pick has just burst out of it, if any */
  bursts: 'gem' | 'gift' | null;
  /** the well, when this is it: its fetch, its countdown and the price of not waiting */
  well: GardenWell | null;
  at: number;
  onFetch: (pay?: number) => void;
  onWater: () => void;
  onPick: () => void;
  onRaise: () => void;
  /** missing until moving arrives in the first week, as is `onShed` until the shed does */
  onMove?: () => void;
  onShed?: () => void;
}): React.JSX.Element {
  const t = useT();
  const named = kindNamed(t, thing.kind);
  const toward = towardWords(t, thing, number);
  const share = thing.toward && thing.toward.of > 0 ? Math.min(1, thing.toward.done / thing.toward.of) : 0;
  const state = stageWords(t, thing);
  const placed = thing.u !== null;
  // A grown tree with gems to pick still drinks toward its next crop; one whose crop waits does not.
  const canWater = placed && thing.toward !== null;
  const harvest = gardenUse(thing.kind) === 'harvest';
  const raised = thing.top > 1;
  const growing = thing.stage < 2;
  const short = thing.raise ? Math.max(0, thing.raise.gewher - gewher) : 0;
  return (
    <div className="garden-sheet garden-detail">
      {/* Picked, it gives a little and what it bore bursts out of it, here where the eye is rather than behind the sheet. */}
      <div className="garden-detail-figure">
        <img
          key={reveal ? `look-${reveal.n}` : 'picture'}
          src={pictureUrl(cardPictureOf(thing.kind, thing.stage, thing.ready, thing.level))}
          alt=""
          className={`garden-detail-picture${bursts ? ' is-picked' : ''}${reveal ? ' is-revealed' : ''}`}
          style={{ '--reveal': `${REVEAL_MS}ms` } as React.CSSProperties}
        />
        {bursts && (
          <span className="garden-burst" aria-hidden="true">
            <span className="garden-burst-sign">{bursts === 'gem' ? <GemIcon size={14} /> : <GiftIcon size={14} />}</span>
            {bursts === 'gem' && [-1, 0, 1].map((n) => <span key={n} className="garden-spark" style={{ '--dx': `${n * 14}px` } as React.CSSProperties}><GemIcon size={9} /></span>)}
          </span>
        )}
      </div>
      <h2 className="garden-sheet-title">{named.name}</h2>
      <p className="garden-detail-meta">{[named.meaning, state].filter(Boolean).join(' · ')}</p>
      {/* The well is neither: it is the garden's water, which its own lines below say. */}
      {thing.kind !== 'well' && (
        <p className={`garden-use garden-use--${harvest ? 'harvest' : 'decoration'}`}>
          {harvest && <GemIcon size={14} />}
          {harvest ? t('garden.use.harvest') : t('garden.use.decoration')}
        </p>
      )}
      {raised && <p className="garden-level">{t('garden.level', { level: number(thing.level), top: number(thing.top) })}</p>}
      <p className="garden-sheet-sub">{kindAbout(t, thing.kind)}</p>
      {well && <WellDetail well={well} at={at} gewher={gewher} busy={busy === 'fetch'} number={number} onFetch={onFetch} />}
      {toward && thing.toward && (
        <div className="garden-progress">
          <div className="garden-bar" role="progressbar" aria-valuemin={0} aria-valuemax={thing.toward.of} aria-valuenow={thing.toward.done} aria-label={toward}>
            <span style={{ width: `${share * 100}%` }} />
          </div>
          <span className="garden-progress-words">{toward}</span>
        </div>
      )}
      {thing.watered && <p className="garden-hint">{t('garden.byWell')}</p>}
      {harvest && <p className="garden-hint">{dailyWords(t, thing, number)}</p>}
      {thing.kind === 'beehive' && <p className="garden-hint">{t('garden.hive.flowers', { count: number(HONEY_PER_FLOWER) })}</p>}
      {isTree(thing.kind) && !thing.ready && <p className="garden-hint">{t('garden.tree.bears', { count: number(TREE_CROP_DROPS) })}</p>}
      {isTree(thing.kind) && cropGewherOf(thing.kind) > 0 && <p className="garden-hint">{t('garden.tree.cropGems', { count: number(cropGewherOf(thing.kind)) })}</p>}
      {raised && (thing.raise === null ? <p className="garden-hint">{t('garden.raise.top')}</p> : growing ? <p className="garden-hint">{t('garden.raise.growing')}</p> : <p className="garden-hint garden-raise-adds">{raiseWords(t, thing, number)}</p>)}
      {(note || failed) && (
        <p className={failed ? 'garden-failed' : 'garden-note'} role={failed ? 'alert' : 'status'}>
          {failed ?? note}
        </p>
      )}
      <div className="garden-detail-actions">
        {/* A full well is fetched above, never picked. */}
        <Folding open={thing.ready && thing.kind !== 'well'}>
          <Button block busy={busy === `harvest:${thing.id}`} onClick={onPick}>
            {thing.pays > 0 && <GemIcon size={18} />}
            {thing.pays > 0 ? t(thing.pays === 1 ? 'garden.harvest.one' : 'garden.harvest', { count: number(thing.pays) }) : t('garden.pickCrop')}
          </Button>
        </Folding>
        {canWater && (
          <Button block busy={busy === `water:${thing.id}`} disabled={water === 0} whyDisabled={t('garden.pour.none')} onClick={onWater}>
            {t('garden.waterThis')}
          </Button>
        )}
        {thing.raise && !growing && (
          <Button
            block
            variant="secondary"
            busy={busy === `raise:${thing.id}`}
            disabled={short > 0}
            whyDisabled={t('garden.shop.short', { count: number(short) })}
            aria-label={t('garden.raise.named', { name: named.name, count: number(thing.raise.gewher) })}
            onClick={onRaise}
          >
            <GemIcon size={18} />
            {t('garden.raise.button', { count: number(thing.raise.gewher) })}
          </Button>
        )}
        {(onMove || (onShed && placed && thing.kind !== 'well')) && (
          <div className="garden-actions-row">
            {onMove && (
              <Button variant="secondary" onClick={onMove}>
                {placed ? t('garden.move') : t('garden.place')}
              </Button>
            )}
            {onShed && placed && thing.kind !== 'well' && (
              <Button variant="ghost" busy={busy === `move:${thing.id}`} onClick={onShed}>
                {t('garden.toShed')}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
