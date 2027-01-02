import { memo, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Animated, BackHandler, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import {
  PATH_GEOMETRY,
  PATH_MOTION,
  PATH_RETURN,
  PATH_START_WORDS,
  findsPlaceFirst,
  hevaloEats,
  isSoraniDialect,
  lessonPath,
  continues,
  mascotSpot,
  openingStops,
  pathChanges,
  pathLand,
  pathScene,
  pathSnapshot,
  type LessonPath as Path,
  type PathChanges,
  type PathSection,
  type PathSnapshot,
  type PathUnit,
  type PlacedStop,
} from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { onAccountChange } from '../auth/accountReset';
import { useAuth } from '../auth/AuthContext';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { formatNumber, sideBySide } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore } from '../keyboard/deviceStore';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { timing, useEnter, usePressSink } from '../theme/animate';
import { display, sectionLabel } from '../theme/fonts';
import { Icon } from '../theme/Icon';
import { duration, pressedDim } from '../theme/motion';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography, wash } from '../theme/tokens';
import { notePlaceOffered, placeOffered } from '../learn/findPlace';
import { JumpSheet } from './JumpSheet';
import { REST, TONES, levelWords, stopLabel, type ToneColors } from './path';
import { MASCOT_MIN_WIDTH, PathMascot } from './PathMascot';
import { UnitLandmark, UnitScenery, UpcomingSign, type RailSection } from './PathWorld';
import { ChapterArt } from './PathScene';
import { SkillNodeView, type StopChange, type StopStamp } from './SkillNodeView';
import { StopCard, type StopActions } from './StopCard';
import { UnitGuide } from './UnitGuide';
import { UnitDownload } from '../offline/UnitDownload';
import type { CourseMap, SkillNode } from './types';
import { pageWidth } from '../theme/pageWidth';
import { useSteady } from '../theme/useSteady';
import { useAnimated } from '../theme/useAnimated';
import { useNewest } from '../theme/useNewest';
import { useMeasured } from '../theme/useLastWhile';

const { node: NODE } = PATH_GEOMETRY;
const PHONE_WIDTH = 390;
/** How far under its stop's button a card begins: the stop's base and a little air, as on the website. */
const CARD_BELOW = 26;

type Unit = PathUnit<SkillNode>;
type Section = PathSection<SkillNode>;

/**
 * The path last drawn for each course, kept while the app runs, so a return from a lesson can animate what changed
 * (shared `pathChanges`) instead of only showing the new state.
 */
const LAST_DRAWN = new Map<string, PathSnapshot>();

/** Units whose stops have already risen into place, by course; each rises once per app run. */
const RISEN = new Set<string>();

/** The first time a unit is seen, its stops rise into place one after another: how far each unit has come, or null without `seen`, where nothing rises. */
function useRises(courseId: string | undefined, units: readonly Unit[], seen: ReadonlySet<string> | null | undefined): (unit: Unit) => Animated.Value | null {
  const rises = useRef(new Map<string, Animated.Value>());
  const riseOf = useCallback(
    (unit: Unit) => {
      const value = rises.current.get(unit.unitId) ?? new Animated.Value(RISEN.has(`${courseId}:${unit.unitId}`) ? 1 : 0);
      rises.current.set(unit.unitId, value);
      return value;
    },
    [courseId],
  );
  useEffect(() => {
    for (const unit of units) {
      const mark = `${courseId}:${unit.unitId}`;
      if (!seen?.has(unit.unitId) || RISEN.has(mark)) continue;
      RISEN.add(mark);
      Animated.timing(riseOf(unit), {
        toValue: 1,
        duration: PATH_MOTION.riseMs + PATH_MOTION.riseEach * unit.stops.length,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start();
    }
  }, [seen, units, courseId, riseOf]);
  const still = seen === undefined;
  return useMemo(() => (still ? () => null : riseOf), [still, riseOf]);
}

/*
 * The finished stops already stamped on this phone, per person and course, kept across visits so each is stamped once,
 * the first time the learner is back on the road after finishing it; held here too once read, for the rest of the run.
 * The first visit counts everything finished so far as stamped.
 */
const STAMPED = new Map<string, ReadonlySet<string>>();
const stampsKey = (userId: string, courseId: string): string => `hevalo_stamped_v2:${userId}:${courseId}`;

// What was drawn and risen is the signed-in person's road; the next person's starts afresh.
onAccountChange(() => {
  LAST_DRAWN.clear();
  RISEN.clear();
  STAMPED.clear();
});

function readStamps(raw: string | null): Set<string> | null {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(value) ? new Set(value.filter((k): k is string => typeof k === 'string')) : null;
  } catch {
    return null;
  }
}

function keepStamps(place: string, keys: ReadonlySet<string>): void {
  STAMPED.set(place, keys);
  void deviceStore.set(place, JSON.stringify([...keys]));
}

/** Every finished topic on the road, by key. */
function finishedKeys(path: Path<SkillNode>): string[] {
  return path.units.flatMap((u) => u.stops.filter((p) => p.stop.kind === 'skill' && p.stop.state === 'done').map((p) => p.stop.key));
}

/** A stamp simply there. */
const STAMP_SHOWN: StopStamp = { pressing: false, delay: 0, onStamped: () => undefined };
/** A stamp waits this long on a plain visit, so the tile is seen as it was before it is stamped. */
const STAMP_SETTLE_MS = 450;

/** What a return from a lesson changed, and where the learner was before it. */
interface Return {
  changes: PathChanges;
  /** The current skill before the lesson. */
  was: string | null;
}

/** The stop for the screen to scroll to. */
export interface PathFocus {
  key: string;
  /** The stop's centre, from the top of the path. */
  y: number;
  /** A skill to do now, rather than the end of everything open. */
  current: boolean;
}

/** Where a unit of the open section sits, from the path's top, so the screen can name it in the pinned header. */
export interface UnitPlace {
  unitId: string;
  /** The unit's top, the end of its heading (or divider), and its end. */
  top: number;
  bannerBottom: number;
  bottom: number;
  /** How tall the unit's own banner is, larger letters and all; null for a unit that begins with a divider. */
  banner: number | null;
  number: number;
  title: string;
  tone: ToneColors;
  /** Its section, from 1; null in a single-section course, where sections are not named. */
  section: number | null;
  /** Skills finished, of `total`, and whether the learner is in this unit now. */
  done: number;
  total: number;
  here: boolean;
  /** Opens the unit's guide; absent when it has none. */
  openGuide?: () => void;
  /** To the lesson to do now, its card open, from the unit's banner; `goLabel` says where. */
  onGo?: () => void;
  goLabel?: string;
}

/** How long Learn lets the road settle before it offers the test that finds the learner's place. */
const PLACE_AFTER_MS = 1400;

/**
 * One course as a lesson path, one section open at a time. Units are grouped into sections by level (shared
 * `lessonPath`). Earlier sections collapse to a card that reopens them; later ones are shut cards that may offer a
 * jump test (JumpSheet). A course without levels is one section with no cards.
 *
 * In the open section each unit's stops follow one winding line beside its landmark (PathWorld). A tapped stop opens
 * its card under it (StopCard), and a tap anywhere else on the road closes it. The first unit sits
 * under a heading with its guide and the unit map; later units start at a divider. The pinned header (PinnedUnit)
 * repeats the heading once it scrolls away.
 *
 * Callbacks report layout back to the screen: `onFocus` the stop to scroll to (null while its section is shut),
 * `onUnits` the open section's units for the pinned header, and `onCourse` every unit for the unit map. `reveal`
 * opens a unit's section and reports its position through `onReveal`. `near`, `seen` and `inView` say which units
 * to draw in full, which rise into place, and which animates; without them, the units round the current stop are
 * drawn and nothing waits.
 *
 * Returning from a lesson, the path animates the changes before moving on (shared `PATH_RETURN`): rings fill,
 * topics become their wax seals and earn apples, padlocks open and prizes burst, then the bubble, page and Hevalo move to the
 * new current skill. Until then the focus stays where the learner was. Under Reduce Motion the path is drawn
 * as it now is.
 */
export const LessonPath = memo(function LessonPath({
  map,
  dialect,
  due,
  openReview = null,
  onFocus,
  onUnits,
  onCourse,
  near,
  seen,
  inView,
  onOpenRail,
  reveal,
  onReveal,
  onCard,
}: {
  map: CourseMap;
  /** The course's dialect, whose own words the bubble over the stop to do now speaks. */
  dialect?: string;
  due: number;
  /** A review left part-way through, which the review stop picks up rather than starting another beside it. */
  openReview?: string | null;
  onFocus: (focus: PathFocus | null) => void;
  /** Where each unit of the open section lies, once laid out, for the pinned header. */
  onUnits?: (units: UnitPlace[]) => void;
  /** Every unit of the course by section, for the unit map. */
  onCourse?: (sections: RailSection[]) => void;
  /** Units near the screen, drawn in full; without it, those round the current stop. */
  near?: ReadonlySet<string>;
  /** Units on screen, whose stops rise into place the first time; null before the screen has measured them. */
  seen?: ReadonlySet<string> | null;
  /** The unit in the middle of the screen, the only one that animates. */
  inView?: string | null;
  /** Opens the unit map from a heading's map button. */
  onOpenRail?: () => void;
  /** A unit to bring into view; `at` tells one request from the next. */
  reveal?: { unitId: string; at: number } | null;
  /** Where the requested unit (or its shut section's card) sits, from the top of the path. */
  onReveal?: (y: number) => void;
  /** Where an open stop's card spans, from its stop's top to its own foot, from the top of the path, to scroll it into view. */
  onCard?: (top: number, bottom: number) => void;
}): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { user } = useAuth();
  const { scheme } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const live = useMotionAlive();
  const path = useMemo(() => lessonPath(map, { due, offerJumps: true }), [map, due]);
  const courseId = map.course.id;
  // Each unit's lessons as the road has them now, for its download (offline/UnitDownload.tsx).
  const unitLessons = useMemo(() => new Map(map.units.map((u) => [u.unitId, u.skills.flatMap((s) => (s.lessons ?? []).map((l) => l.lessonId))])), [map]);

  /*
   * Worked out while the new path is drawn, so its first frame is the one the changes start from. Kept until the
   * next return: a redraw for another reason (the review count arriving) must not cut it short.
   */
  const fresh = useMemo<Return | null>(() => {
    const before = LAST_DRAWN.get(courseId) ?? null;
    const changes = reduce ? null : pathChanges(before, path);
    if (!changes) return null;
    const was = before ? (Object.keys(before).find((key) => before[key]!.state === 'current') ?? null) : null;
    return { changes, was };
  }, [path, courseId, reduce]);
  const [kept, setKept] = useState<Return | null>(fresh);
  /*
   * The open section: the one picked from its card; else, on a return, the one the lesson was played in; else the
   * one holding the focus. A pick lasts until the learner moves into another section or returns from a lesson
   * played elsewhere.
   */
  const [picked, setPicked] = useState<number | null>(null);
  const [pickedFor, setPickedFor] = useState(path.section);
  if (pickedFor !== path.section) {
    setPickedFor(path.section);
    setPicked(null);
  }
  // Under Reduce Motion, even if switched on mid-return, the path is simply drawn as it is.
  const back = reduce ? null : kept;
  // The bubble, page and Hevalo move to the new current skill once the rest has moved.
  const [moved, setMoved] = useState<Return | null>(null);
  const movedOn = back !== null && back.changes.current !== null && moved === back;
  const playedIn = back && !movedOn ? playedSection(path, back) : null;
  if (fresh && fresh !== kept) {
    setKept(fresh);
    const playedIn = playedSection(path, fresh);
    if (picked !== null && playedIn !== null && playedIn !== picked) setPicked(null);
  }
  useEffect(() => {
    LAST_DRAWN.set(courseId, pathSnapshot(path));
  }, [path, courseId]);
  // The stops stamped on this phone: read once per person and course, and on a first visit every finished stop so far.
  const stampsAt = stampsKey(user?.id ?? '', courseId);
  const [stamped, setStamped] = useState<ReadonlySet<string> | null>(() => STAMPED.get(stampsAt) ?? null);
  const firstPath = useRef(path);
  useNewest(firstPath, path);
  useEffect(() => {
    const known = STAMPED.get(stampsAt);
    if (known) {
      setStamped(known);
      return;
    }
    let alive = true;
    void deviceStore.get(stampsAt).then((raw) => {
      if (!alive) return;
      const kept = readStamps(raw);
      const next = kept ?? new Set(finishedKeys(firstPath.current));
      if (kept) STAMPED.set(stampsAt, next);
      else keepStamps(stampsAt, next);
      setStamped(next);
    });
    return () => {
      alive = false;
    };
  }, [stampsAt]);
  // Under Reduce Motion there is no moment to wait for: what is finished is stamped as it is drawn.
  useEffect(() => {
    if (!reduce || !stamped) return;
    const next = new Set([...stamped, ...finishedKeys(path)]);
    if (next.size === stamped.size) return;
    keepStamps(stampsAt, next);
    setStamped(next);
  }, [reduce, stamped, path, stampsAt]);
  const stampDone = useCallback(
    (key: string) =>
      setStamped((had) => {
        if (!had || had.has(key)) return had;
        const next = new Set([...had, key]);
        keepStamps(stampsAt, next);
        return next;
      }),
    [stampsAt],
  );
  useEffect(() => {
    if (!back) return;
    const id = setTimeout(() => setMoved(back), PATH_RETURN.bubbleAtMs);
    return () => clearTimeout(id);
  }, [back]);
  const waiting = back !== null && moved !== back && back.changes.current !== null && back.was !== null;
  const focusKey = waiting ? back.was : path.focus;
  const focusSection = sectionOf(path, focusKey) ?? path.section;
  const open = Math.min(path.sections.length - 1, picked ?? playedIn ?? focusSection);
  const shown = path.sections[open] ?? null;
  const named = path.sections.length > 1;

  // The screen width less gutters until the path is measured, so it draws at once.
  const [width, setWidth] = useState(() => (pageWidth() || PHONE_WIDTH) - 2 * layout.gutter);
  // The stop whose card is open, by key, so the card follows the stop through a redraw.
  const [card, setCard] = useState<{ key: string; unitId: string } | null>(null);
  // A layout that moves while a card is open moves the card with it.
  const [, setCardMoved] = useState(0);
  const cardOpen = useRef(false);
  useNewest(cardOpen, card !== null);
  const moveCard = useCallback(() => {
    if (cardOpen.current) setCardMoved((n) => n + 1);
  }, [setCardMoved]);
  const [guide, setGuide] = useState<{ title: string; skills: SkillNode[] } | null>(null);
  const [jumpTo, setJumpTo] = useState<Unit | null>(null);
  // Someone who said they speak and read some Kurdish is offered the test to the nearest chapter it can open, once.
  const [placing, setPlacing] = useState(false);
  const placeFor = user?.road && findsPlaceFirst(user.road.level) ? user.id : null;
  const placeTarget = useMemo(() => path.units.find((u) => u.jump) ?? null, [path]);
  const placeTried = useRef(false);
  useEffect(() => {
    if (!placeFor || !placeTarget || placeTried.current) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    void placeOffered(placeFor).then((offered) => {
      if (!live || offered) return;
      timer = setTimeout(
        () => {
          placeTried.current = true;
          void notePlaceOffered(placeFor);
          setPlacing(true);
          setJumpTo(placeTarget);
        },
        reduce ? 0 : PLACE_AFTER_MS,
      );
    });
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [placeFor, placeTarget, reduce]);
  // Where each unit, and the path under its heading, sit, to find the focus stop.
  const bannerHeight = useRef(0);
  const unitTop = useRef<Record<string, number>>({});
  const unitHeight = useRef<Record<string, number>>({});
  const pathTop = useRef<Record<string, number>>({});
  // Where each section's card, and the open section, sit.
  const sectionTop = useRef<Record<string, number>>({});
  // The path mirrors with the app for right-to-left languages (reports/direction).
  const sign = dir.row === 'row-reverse' ? -1 : 1;
  const openUnits = useMemo(() => shown?.units ?? [], [shown]);

  const underWay = path.current !== null;
  const report = useCallback(() => {
    if (!focusKey || !shown) return onFocus(null);
    for (const unit of openUnits) {
      const placed = unit.stops.find((p) => p.stop.key === focusKey);
      if (!placed) continue;
      const s = sectionTop.current[shown.key];
      const u = unitTop.current[unit.unitId];
      const p = pathTop.current[unit.unitId];
      if (s !== undefined && u !== undefined && p !== undefined) onFocus({ key: focusKey, y: s + u + p + placed.y, current: underWay });
      return;
    }
    // The focus stop is in a shut section.
    onFocus(null);
  }, [underWay, focusKey, onFocus, openUnits, shown]);

  useEffect(() => {
    report();
  }, [report]);

  // A unit requested from the map: open its section, then report where it is once laid out.
  const asked = useRef<{ unitId: string; at: number } | null>(null);
  const answer = useCallback(() => {
    const want = asked.current;
    if (!want || !onReveal) return;
    const at = path.sections.findIndex((s) => s.units.some((u) => u.unitId === want.unitId));
    const section = path.sections[at];
    if (!section) return;
    if (at !== open) {
      const card = sectionTop.current[section.key];
      if (section.state === 'locked' && card !== undefined) {
        asked.current = null;
        onReveal(card);
      }
      return;
    }
    const s = sectionTop.current[section.key];
    const u = unitTop.current[want.unitId];
    if (s === undefined || u === undefined) return;
    asked.current = null;
    onReveal(s + u);
  }, [onReveal, path.sections, open]);
  const requested = useSteady((want: { unitId: string; at: number }) => {
    asked.current = want;
    const at = path.sections.findIndex((s) => s.units.some((u) => u.unitId === want.unitId));
    if (at >= 0 && path.sections[at]!.state !== 'locked' && at !== open) setPicked(at);
    answer();
  });
  // Only a new request opens a section, not a new path.
  useEffect(() => {
    if (reveal) requested(reveal);
  }, [reveal, requested]);

  /*
   * A banner's press: the stop to do now (with the road finished, the furthest point reached) with its card open, its
   * section opened first if another is; the card brings itself and its stop into view (`onCard`). Read through a ref so
   * the banners keep one handler while the path changes.
   */
  const goNow = useRef<() => void>(() => undefined);
  const goToLesson = useCallback(() => goNow.current(), []);
  const goLabel = path.current ? t('coursemap.path.jump') : t('coursemap.path.jumpEnd');

  // Where each unit of the open section starts, where its heading ends, and where it ends.
  const currentKey = path.current;
  const placeUnits = useCallback(() => {
    answer();
    if (!onUnits || !shown) return;
    const s = sectionTop.current[shown.key];
    if (s === undefined) return;
    const places: UnitPlace[] = [];
    for (const unit of openUnits) {
      const top = unitTop.current[unit.unitId];
      const height = unitHeight.current[unit.unitId];
      if (top === undefined || height === undefined) return;
      places.push({
        unitId: unit.unitId,
        top: s + top,
        // The first road begins a little under its heading, which ends that much lower.
        bannerBottom: s + top + (pathTop.current[unit.unitId] ?? height) + (places.length === 0 ? UNDER_HEAD : 0),
        bottom: s + top + height,
        banner: places.length === 0 ? bannerHeight.current : null,
        number: unit.number,
        title: unit.title,
        tone: TONES[scheme][unit.tone],
        section: named ? unit.section : null,
        done: unit.done,
        total: unit.total,
        here: unit.stops.some((p) => p.stop.key === currentKey),
        openGuide: unit.guide.length > 0 ? () => setGuide({ title: t('coursemap.path.guideFor', { unit: unit.title }), skills: unit.guide }) : undefined,
        onGo: goToLesson,
        goLabel,
      });
    }
    onUnits(places);
  }, [onUnits, openUnits, shown, currentKey, scheme, named, t, answer, goToLesson, goLabel]);

  // Every unit by section, for the unit map.
  useEffect(() => {
    onCourse?.(
      path.sections.map((section) => ({
        number: named ? section.number : null,
        level: levelWords(section.level)?.name ?? null,
        units: section.units.map((u) => ({
          unitId: u.unitId,
          number: u.number,
          title: u.title,
          tone: TONES[scheme][u.tone],
          done: u.done,
          total: u.total,
          lessons: {
            done: u.stops.reduce((sum, { stop }) => sum + ('lessonsDone' in stop ? stop.lessonsDone : 0), 0),
            total: u.stops.reduce((sum, { stop }) => sum + ('lessonsTotal' in stop ? stop.lessonsTotal : 0), 0),
          },
          here: u.stops.some((p) => p.stop.key === path.current),
        })),
      })),
    );
  }, [onCourse, path, scheme, named]);

  const lesson = (lessonId: string) => {
    setCard(null);
    navigation.navigate('Lesson', { lessonId, courseId: map.course.id });
  };
  const review = () => {
    setCard(null);
    if (openReview) navigation.navigate('Practice', { sessionId: openReview });
    else navigation.navigate('Practice');
  };

  // One stable object per stop for the whole return, so each stop plays its change once.
  const stopChanges = useMemo(() => (back ? changesByStop(back, path.units) : {}), [back, path.units]);
  // Hevalo stands by the previous skill until the path moves on, and only when there is room for him.
  const mascotAt = path.current && width >= MASCOT_MIN_WIDTH ? (waiting ? back.was : path.current) : null;
  // The stop to do now in a unit, so its playful touches keep off Hevalo beside it and the bubble over it.
  const hereIn = (unit: Unit): PlacedStop<SkillNode> | null => unit.stops.find((p) => p.stop.key === mascotAt) ?? null;
  // The bubble over the stop to do now speaks the course's own dialect, whatever the reader's language.
  const startWords = PATH_START_WORDS[isSoraniDialect(dialect) ? 'sorani' : 'kurmanji'];
  const cheer = moved !== null && moved === back && (back.changes.finished.length > 0 || back.changes.opened.length > 0);
  // The stop that bobs: the one to do now, or the previous one until the path moves on.
  const bobAt = path.current ? (waiting ? back.was : path.current) : null;
  const unitOfCurrent = path.units.find((u) => u.stops.some((p) => p.stop.key === path.current))?.unitId ?? null;

  // Units drawn in full: those the screen reports as near, or before it does, those round the current stop.
  const focusIndex = Math.max(
    0,
    openUnits.findIndex((u) => u.stops.some((p) => p.stop.key === focusKey)),
  );
  const drawn = useMemo(
    () => near ?? new Set(openUnits.filter((_, i) => i === 0 || Math.abs(i - focusIndex) <= 1).map((u) => u.unitId)),
    [near, openUnits, focusIndex],
  );
  const moving = (unitId: string): boolean => live && (inView === undefined || inView === unitId);
  const onScreen = (unitId: string): boolean => !seen || seen.has(unitId);
  // The sign at the road's end stands right under the last unit, where that one's section is open.
  const last = openUnits.at(-1);
  const endOnScreen = open < path.sections.length - 1 || !last || onScreen(last.unitId);

  // The next finished stop to stamp, one at a time down the road, once its unit is in view.
  const stampNext = (() => {
    if (reduce || !stamped) return null;
    for (const unit of openUnits) {
      if (!moving(unit.unitId) || !drawn.has(unit.unitId)) continue;
      for (const { stop } of unit.stops) if (stop.kind === 'skill' && stop.state === 'done' && !stamped.has(stop.key)) return stop.key;
    }
    return null;
  })();
  /** A finished topic’s stamp: there already, being pressed now, or waiting its turn; a return's own waits for its moment. */
  const stampOf = (stop: Unit['stops'][number]['stop']): StopStamp | null => {
    if (stop.kind !== 'skill' || stop.state !== 'done') return null;
    const finishing = !!stopChanges[stop.key]?.finishing;
    if (reduce) return STAMP_SHOWN;
    if (!stamped) return finishing ? null : STAMP_SHOWN;
    if (stamped.has(stop.key)) return STAMP_SHOWN;
    if (stop.key !== stampNext) return null;
    return { pressing: true, delay: finishing ? PATH_RETURN.finishAtMs : STAMP_SETTLE_MS, onStamped: () => stampDone(stop.key) };
  };

  // The current stop bobs while its unit is in view.
  const bob = useAnimated(0);
  const bobbing = live && !waiting && unitOfCurrent !== null && (inView === undefined || inView === unitOfCurrent);
  useEffect(() => {
    if (!bobbing) {
      bob.setValue(0);
      return;
    }
    const half = PATH_MOTION.bobMs / 2;
    const run = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: -PATH_MOTION.bob, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
        Animated.timing(bob, { toValue: 0, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
      ]),
    );
    run.start();
    return () => {
      run.stop();
      bob.setValue(0);
    };
  }, [bobbing, bob]);

  const riseOf = useRises(courseId, openUnits, reduce ? undefined : seen);

  // The open card's stop, found afresh on every draw, and where its card goes.
  const opened = useMeasured(() => {
    if (!card || !shown) return null;
    const unit = openUnits.find((u) => u.unitId === card.unitId);
    const placed = unit?.stops.find((p) => p.stop.key === card.key);
    if (!unit || !placed) return null;
    // A stop is laid out before it can be tapped; until then, the road's top.
    const stopTop = (sectionTop.current[shown.key] ?? 0) + (unitTop.current[card.unitId] ?? 0) + (pathTop.current[card.unitId] ?? 0) + placed.y - NODE / 2;
    return { unit, stop: placed.stop, stopTop, top: stopTop + NODE + CARD_BELOW, pointAt: width / 2 + sign * placed.x };
  });
  const openStop = useSteady((unit: Unit, key: string, jump: boolean) => {
    if (jump) setJumpTo(unit);
    else setCard((was) => (was?.key === key ? null : { key, unitId: unit.unitId }));
  });
  const [cardHeight, setCardHeight] = useState(0);
  useNewest(goNow, () => {
    const key = path.focus;
    const unit = path.units.find((u) => u.stops.some((p) => p.stop.key === key));
    if (!key || !unit) return;
    const at = sectionOf(path, key);
    if (at !== null && at !== open) setPicked(at);
    // Already open, perhaps scrolled away: asked to show itself again.
    if (card?.key === key && opened) onCard?.(opened.stopTop, opened.top + cardHeight);
    else setCard({ key, unitId: unit.unitId });
  });
  const [roadEnd, setRoadEnd] = useState(0);
  // Android's back button closes an open card before it leaves the screen.
  useEffect(() => {
    if (!card) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setCard(null);
      return true;
    });
    return () => sub.remove();
  }, [card]);
  const actions: StopActions = {
    onLesson: lesson,
    onReview: review,
    reviewOpen: Boolean(openReview),
    onPractise: (unitId) => {
      setCard(null);
      navigation.navigate('Practice', { mode: 'unit', unitId });
    },
    onTips: (skill) => {
      setCard(null);
      setGuide({ title: t('coursemap.path.tipsFor', { skill: skill.title }), skills: [skill] });
    },
    onStory: (slug) => {
      setCard(null);
      navigation.navigate('StoryReader', { slug });
    },
  };

  const guideOf = (unit: Unit) => (unit.guide.length > 0 ? () => setGuide({ title: t('coursemap.path.guideFor', { unit: unit.title }), skills: unit.guide }) : undefined);

  return (
    <View style={styles.units}>
      {path.sections.map((section, s) =>
        s !== open ? (
          <View
            key={section.key}
            onLayout={(e: LayoutChangeEvent) => {
              sectionTop.current[section.key] = e.nativeEvent.layout.y;
              answer();
            }}
          >
            <SectionCard
              section={section}
              here={s === path.section}
              onOpen={() => {
                setCard(null);
                setPicked(s);
              }}
              onJump={section.jumpTo ? () => setJumpTo(section.jumpTo) : undefined}
            />
          </View>
        ) : (
          <View
            key={section.key}
            testID="lp-section-open"
            onLayout={(e: LayoutChangeEvent) => {
              sectionTop.current[section.key] = e.nativeEvent.layout.y;
              report();
              placeUnits();
              moveCard();
            }}
          >
            {section.units.map((unit, i) => {
              const tone = TONES[scheme][unit.tone];
              const land = pathLand(unit.number - 1);
              const full = drawn.has(unit.unitId);
              const rise = riseOf(unit);
              const cx = (x: number): number => width / 2 + sign * x;
              return (
                <View
                  key={unit.unitId}
                  style={styles.unit}
                  onLayout={(e: LayoutChangeEvent) => {
                    unitTop.current[unit.unitId] = e.nativeEvent.layout.y;
                    unitHeight.current[unit.unitId] = e.nativeEvent.layout.height;
                    report();
                    placeUnits();
                    moveCard();
                  }}
                >
                  {i === 0 ? (
                    <UnitFace
                      number={unit.number}
                      title={unit.title}
                      section={named ? unit.section : null}
                      tone={tone}
                      openGuide={guideOf(unit)}
                      onRail={onOpenRail}
                      onGo={goToLesson}
                      goLabel={goLabel}
                      testID="lp-unit-head"
                      live={moving(unit.unitId)}
                      onHeight={(height) => {
                        bannerHeight.current = height;
                        placeUnits();
                      }}
                    />
                  ) : (
                    <UnitDivider number={unit.number} title={unit.title} />
                  )}
                  {/* Only a unit with a lesson open to play may be taken offline. */}
                  {unit.stops.some((p) => p.stop.kind === 'skill' && p.stop.state !== 'locked') ? (
                    <UnitDownload
                      unitId={unit.unitId}
                      title={unit.title}
                      lessonIds={unitLessons.get(unit.unitId) ?? []}
                      current={unit.stops.some((p) => p.stop.kind === 'skill' && p.stop.state === 'current')}
                    />
                  ) : null}
                  {unit.stops.length > 0 ? (
                    <View
                      style={[styles.path, i === 0 ? styles.pathUnderHead : null, { height: unit.height }]}
                      testID="lp-land"
                      onLayout={(e: LayoutChangeEvent) => {
                        pathTop.current[unit.unitId] = e.nativeEvent.layout.y;
                        setWidth(e.nativeEvent.layout.width);
                        report();
                        placeUnits();
                        moveCard();
                      }}
                    >
                      {width > 0 ? (
                        <>
                          <UnitLandmark land={land} width={width} first={unit.stops[0]?.y} sign={sign} near={full} live={moving(unit.unitId)} />
                          {unit.stops.map((placed, k) => {
                            const jumpHere = unit.jumpKey === placed.stop.key;
                            return (
                              <PathStopView
                                key={placed.stop.key}
                                placed={placed}
                                unit={unit}
                                words={startWords}
                                tone={tone}
                                left={cx(placed.x) - NODE / 2}
                                change={stopChanges[placed.stop.key] ?? null}
                                stamp={stampOf(placed.stop)}
                                jump={jumpHere}
                                near={full}
                                live={moving(unit.unitId)}
                                bob={placed.stop.key === bobAt && !waiting ? bob : null}
                                bobbing={bobbing && placed.stop.key === path.current}
                                risen={rise}
                                place={k}
                                onOpen={openStop}
                                expanded={!jumpHere && card?.key === placed.stop.key}
                                onStart={lesson}
                              />
                            );
                          })}
                          {/* In his apple's unit he eats it there instead (UnitScenery). */}
                          {unit.stops
                            .filter((placed) => placed.stop.key === mascotAt && !hevaloEats(pathScene(unit.number - 1), placed))
                            .map((placed) => {
                              const spot = mascotSpot(placed);
                              const x = cx(spot.x);
                              return (
                                // A new place remounts him, so he arrives there.
                                <PathMascot
                                  key={placed.stop.key}
                                  x={x}
                                  stopY={placed.y}
                                  flip={x > cx(placed.x)}
                                  cheer={cheer}
                                  inSight={onScreen(unit.unitId)}
                                  onPress={() => setCard({ key: placed.stop.key, unitId: unit.unitId })}
                                />
                              );
                            })}
                          <UnitScenery
                            unit={unit}
                            width={width}
                            sign={sign}
                            near={full && width >= MASCOT_MIN_WIDTH}
                            live={moving(unit.unitId)}
                            inSight={onScreen(unit.unitId)}
                            here={hereIn(unit)}
                          />
                        </>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ),
      )}
      {map.upcoming ? <UpcomingSign upcoming={map.upcoming} inSight={endOnScreen} /> : null}
      {opened ? (
        <>
          {/* A tap anywhere else on the road closes the card. */}
          <Pressable style={styles.cardShade} onPress={() => setCard(null)} accessibilityRole="button" accessibilityLabel={t('common.close')} testID="lp-card-close" />
          <StopCard
            key={opened.stop.key}
            stop={opened.stop}
            unit={opened.unit}
            tone={TONES[scheme][opened.unit.tone]}
            top={opened.top}
            left={-layout.gutter}
            width={width}
            pointAt={opened.pointAt}
            onSize={(height) => {
              setCardHeight(height);
              onCard?.(opened.stopTop, opened.top + height);
            }}
            actions={actions}
          />
        </>
      ) : null}
      {/* Where the road ends, and room past it for a card under its last stop, laid over the road rather than in it. */}
      <View
        style={[styles.roadEnd, { height: opened ? Math.max(0, opened.top + cardHeight - roadEnd) : 0 }]}
        onLayout={(e: LayoutChangeEvent) => setRoadEnd(e.nativeEvent.layout.y)}
      />
      <UnitGuide guide={guide} onClose={() => setGuide(null)} />
      <JumpSheet
        unit={jumpTo}
        tone={jumpTo ? TONES[scheme][jumpTo.tone] : null}
        lead={placing ? t('coursemap.jump.placeLead') : null}
        onClose={() => {
          setJumpTo(null);
          setPlacing(false);
        }}
        onStart={() => {
          if (!jumpTo) return;
          setJumpTo(null);
          setPlacing(false);
          navigation.navigate('JumpTest', { courseId, unitId: jumpTo.unitId });
        }}
      />
    </View>
  );
});

/** The section a stop is in, from 0; null for no stop. */
function sectionOf(path: Path<SkillNode>, key: string | null): number | null {
  if (!key) return null;
  const at = path.sections.findIndex((s) => s.units.some((u) => u.stops.some((p) => p.stop.key === key)));
  return at >= 0 ? at : null;
}

/** The section a return's lesson was played in: where its first ring moved, or its first skill was finished. */
function playedSection(path: Path<SkillNode>, { changes }: Return): number | null {
  return sectionOf(path, changes.ring[0]?.key ?? changes.finished[0] ?? null);
}

/** Each stop's part in a return, by its key: only the stops it touches. */
function changesByStop({ changes, was }: Return, units: readonly Unit[]): Record<string, StopChange> {
  const out: Record<string, StopChange> = {};
  const at = (key: string): StopChange => (out[key] ??= {});
  for (const ring of changes.ring) at(ring.key).ring = ring;
  for (const key of changes.finished) {
    at(key).finishing = true;
    // It turns gold from its previous look: the current stop, or an open one beside it.
    at(key).wasLook = key === was ? 'current' : 'available';
  }
  for (const key of changes.opened) at(key).opening = true;
  if (changes.current && was !== null) at(changes.current).arriving = true;
  // A unit whose last topics were just finished wins its prize: its story, or its chest.
  for (const unit of units) {
    const end = unit.stops[unit.stops.length - 1]?.stop;
    const won = end?.kind === 'story' ? end.open : end?.kind === 'trophy' ? end.earned : false;
    if (end && won && unit.stops.some((p) => changes.finished.includes(p.stop.key))) at(end.key).unlocking = true;
  }
  return out;
}

/** A stop with its screen-reader label, and "Start" over the current skill or "Jump here?" on a unit that can be jumped to. */
const PathStopView = memo(function PathStopView({
  placed,
  unit,
  words: startWords,
  tone,
  left,
  change,
  stamp,
  jump,
  near,
  live,
  bob,
  bobbing,
  risen,
  place,
  expanded,
  onOpen,
  onStart,
}: {
  placed: PlacedStop<SkillNode>;
  unit: Unit;
  /** The course's own words for the bubble over the stop to do now. */
  words: { start: string; going: string };
  tone: ToneColors;
  left: number;
  change: StopChange | null;
  stamp: StopStamp | null;
  jump: boolean;
  near: boolean;
  /** Its unit is in view and the app in front. */
  live: boolean;
  bob: Animated.Value | null;
  bobbing: boolean;
  /** How far its unit has risen into place the first time it is seen, and this stop's place in it. */
  risen: Animated.Value | null;
  place: number;
  expanded: boolean;
  /** It was tapped: its card opens, or the test that jumps ahead. */
  onOpen: (unit: Unit, key: string, jump: boolean) => void;
  onStart: (lessonId: string) => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { stop, y } = placed;
  const { words, state } = stopLabel(stop, unit);
  const label = jump
    ? t('coursemap.jump.label', { n: formatNumber(unit.number, locale) })
    : t(words.key, { ...words.params, ...(state ? { state: t(state) } : {}) });
  const current = stop.kind === 'skill' && stop.state === 'current' && stop.launch ? stop : null;
  const going = current ? continues(current) : false;
  const word = current ? (going ? startWords.going : startWords.start) : '';
  const said = current ? (going ? t('learn.continue.button') : t('coursemap.path.start')) : '';
  const whole = PATH_MOTION.riseMs + PATH_MOTION.riseEach * unit.stops.length;
  const from = (place * PATH_MOTION.riseEach) / whole;
  const to = Math.min(1, (place * PATH_MOTION.riseEach + PATH_MOTION.riseMs) / whole);
  const rise = risen ? risen.interpolate({ inputRange: [0, from, to, 1], outputRange: [0, 0, 1, 1] }) : null;
  return (
    <SkillNodeView
      stop={stop}
      left={left}
      top={y - NODE / 2}
      tone={tone}
      unitTone={unit.tone}
      label={label}
      callout={current ? { text: word, label: `${said}: ${current.skill.title}` } : undefined}
      change={change}
      jump={jump ? { text: t('coursemap.jump.bubble') } : undefined}
      milestone={stop.kind === 'story' || stop.kind === 'trophy' ? { number: formatNumber(unit.number, locale) } : null}
      stamp={stamp}
      near={near}
      live={live}
      bob={bob}
      bobbing={bobbing}
      rise={rise}
      expanded={jump ? undefined : expanded}
      onPress={() => onOpen(unit, stop.key, jump)}
      onStart={current?.launch ? () => onStart(current.launch!) : undefined}
    />
  );
});

/** The divider before each unit after a section's first: its number and name between two hairlines. The name wraps. */
function UnitDivider({ number, title }: { number: number; title: string }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const chapter = t('coursemap.path.unit', { n: formatNumber(number, locale) });
  return (
    <View style={[styles.divider, { flexDirection: dir.row }]} testID="lp-unit-divider" accessible accessibilityRole="header" accessibilityLabel={unitHeading(chapter, title)}>
      <View style={[styles.hairline, { backgroundColor: REST[scheme].line }]} />
      <View style={styles.dividerWords}>
        <Text style={[styles.dividerEyebrow, { color: colors.textSecondary }]}>{chapter}</Text>
        {/* Course text keeps its own direction on a right-to-left page. */}
        <Text style={[styles.dividerTitle, dir.free, { color: colors.textPrimary }]}>{title}</Text>
      </View>
      <View style={[styles.hairline, { backgroundColor: REST[scheme].line }]} />
    </View>
  );
}

/** A unit's place and name as one heading: "Section 1, Chapter 2, Family & Food". */
function unitHeading(number: string, title: string, section?: string | null): string {
  return section ? `${section}, ${number}, ${title}` : `${number}, ${title}`;
}

/**
 * A unit's heading on its own colour, standing on its darker lip: "Section 1 · Chapter 2" over its name (no section in
 * a single-section course), the chapter's vignette beside it as a window the banner's foot and seam crop, and past the
 * seam in the lip's colour at the far end the guide's book and the unit map. A press on the name sinks the banner onto
 * its lip and goes to the lesson to do now (`onGo`). PinnedUnit wears the same face.
 */
export function UnitFace({
  number,
  title,
  section,
  tone,
  openGuide,
  onRail,
  onGo,
  goLabel,
  testID,
  live = true,
  onHeight,
}: {
  number: number;
  title: string;
  section: number | null;
  /** The unit's own colours. */
  tone: ToneColors;
  openGuide?: () => void;
  onRail?: () => void;
  /** To the lesson to do now, its card open; `goLabel` says where. */
  onGo?: () => void;
  goLabel?: string;
  testID?: string;
  /** On screen, so its vignette may move; the pinned one always is. */
  live?: boolean;
  onHeight?: (height: number) => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const dir = useDirection();
  const press = usePressSink(BANNER_SINK, Boolean(onGo));
  const reduce = useReducedMotion();
  const chapter = t('coursemap.path.unit', { n: formatNumber(number, locale) });
  const eyebrow = section !== null ? t('coursemap.path.sectionUnit', { section: formatNumber(section, locale), unit: formatNumber(number, locale) }) : chapter;
  const sectionWords = section !== null ? t('coursemap.path.section', { n: formatNumber(section, locale) }) : null;
  const buttons = Boolean(openGuide || onRail);
  // The app mirrors its own rows for a right-to-left language; the far end is then on the left.
  const mirrored = dir.row === 'row-reverse';
  return (
    <View style={styles.bannerStand} testID={testID} onLayout={onHeight ? (e: LayoutChangeEvent) => onHeight(e.nativeEvent.layout.height) : undefined}>
      <View style={[styles.bannerLip, { backgroundColor: tone.lip }]} />
      <Animated.View style={[styles.banner, { flexDirection: dir.row, backgroundColor: tone.fill, transform: [{ translateY: press.sink }] }]}>
        <View style={styles.pin}>
          <View style={styles.pinWords} accessible accessibilityRole="header" accessibilityLabel={unitHeading(chapter, title, sectionWords)}>
            <Text style={[styles.eyebrow, dir.text, { color: tone.ink }]}>{eyebrow}</Text>
            {/* Course text keeps its own direction on a right-to-left page, clear of the vignette. */}
            <Text style={[styles.pinTitle, dir.free, mirrored ? styles.pinTitleBesideLeft : styles.pinTitleBeside, { color: tone.ink }]}>{title}</Text>
          </View>
          {/* The chapter's own vignette beside its name, against the seam and the banner's foot, which crop it. */}
          <View style={[styles.pinArt, mirrored ? styles.pinArtLeft : styles.pinArtEnd]} pointerEvents="none">
            <ChapterArt chapter={number - 1} fill={tone.fill} lip={tone.lip} height={PIN_ART_H} live={live} />
          </View>
          {/* Laid over the name and vignette rather than round them, so the heading stays a heading for screen readers. */}
          {onGo ? (
            <Pressable
              onPress={onGo}
              onPressIn={press.onPressIn}
              onPressOut={press.onPressOut}
              accessibilityRole="button"
              accessibilityLabel={goLabel}
              testID="lp-unit-go"
              reach="none"
              style={({ pressed }) => [StyleSheet.absoluteFill, pressed && reduce ? { backgroundColor: tone.lip, opacity: HELD_WASH } : null]}
            />
          ) : null}
        </View>
        {buttons ? (
          <View style={[styles.pinActions, { borderColor: tone.lip }, dir.rtl ? styles.seamEnd : styles.seamStart]}>
            {openGuide ? (
              <Pressable
                onPress={openGuide}
                accessibilityRole="button"
                accessibilityLabel={t('coursemap.path.guideFor', { unit: title })}
                testID="lp-unit-guide"
                style={({ pressed }) => [styles.pinButton, { opacity: pressed ? pressedDim : 1 }]}
              >
                <Icon name="book" size={24} color={tone.ink} />
              </Pressable>
            ) : null}
            {onRail ? (
              <Pressable
                onPress={onRail}
                accessibilityRole="button"
                accessibilityLabel={t('learn.map.title')}
                testID="lp-unit-rail"
                style={({ pressed }) => [styles.pinButton, { opacity: pressed ? pressedDim : 1 }]}
              >
                <Icon name="flag" size={24} color={tone.ink} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** How far a pressed banner sinks toward its lip, half the lip, so it still stands on it. */
const BANNER_SINK = 3;
/** Under Reduce Motion a held banner does not move; its name is washed with the lip's colour instead. */
const HELD_WASH = 0.25;

/** The vignette's height in the banner, a size down from the banner's own so a long name keeps whole words beside it, and the room the name leaves it. */
const PIN_ART_H = 90;
const PIN_ART_ROOM = 90;
/** How far a banner stands above its lip. */
const BANNER_LIP = 6;

/**
 * A section that is not open, as a card: its number, level name and description, and progress, or for a shut
 * section how many chapters it holds. Done or begun sections open on tap; shut ones may offer a jump test.
 */
function SectionCard({ section, here, onOpen, onJump }: { section: Section; here: boolean; onOpen: () => void; onJump?: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const n = (v: number): string => formatNumber(v, locale);
  const number = t('coursemap.path.section', { n: n(section.number) });
  const level = levelWords(section.level);
  const eyebrow = number;
  const name = level ? t(level.name) : null;
  const title = name ?? number;
  const count = section.units.length === 1 ? t('coursemap.path.sectionUnitsOne') : t('coursemap.path.sectionUnits', { count: n(section.units.length) });
  const status =
    section.state === 'done'
      ? t('coursemap.path.sectionDone')
      : section.state === 'locked'
        ? count
        : t('coursemap.path.sectionProgress', { done: n(section.unitsDone), total: n(section.units.length) });
  const after = section.state === 'locked' && section.number > 1 ? t('coursemap.path.sectionOpensAfter', { n: n(section.number - 1) }) : null;
  const label = [eyebrow, name, level ? t(level.hint) : null, here ? t('coursemap.path.sectionHere') : null, status, section.state === 'done' ? count : null, after]
    .filter(Boolean)
    .join(', ');
  const badge =
    section.state === 'done' ? (
      <View style={[styles.cardBadge, { backgroundColor: colors.gold }]}>
        <Icon name="check" size={22} color={colors.textOnGold} />
      </View>
    ) : section.state === 'locked' ? (
      <View style={[styles.cardBadge, { backgroundColor: colors.controlTrack }]}>
        <Icon name="lock" size={20} color={colors.textSecondary} />
      </View>
    ) : (
      <View style={[styles.cardBadge, { backgroundColor: wash(colors.primary) }]}>
        <Text style={[styles.cardBadgeNumber, { color: colors.primary }]}>{n(section.number)}</Text>
      </View>
    );
  const words = (
    <View style={styles.cardWords}>
      <Text style={[styles.cardEyebrow, dir.text, { color: colors.textSecondary }]}>{eyebrow}</Text>
      {name ? <Text style={[styles.cardTitle, dir.text, { color: colors.textPrimary }]}>{title}</Text> : null}
      {level ? <Text style={[styles.cardLine, dir.text, { color: colors.textSecondary }]}>{t(level.hint)}</Text> : null}
      <Text style={[styles.cardLine, dir.text, { color: here ? colors.primary : colors.textSecondary }]}>
        {sideBySide([here ? t('coursemap.path.sectionHere') : null, status], locale)}
      </Text>
      {section.state === 'done' ? <Text style={[styles.cardLine, dir.text, { color: colors.textSecondary }]}>{count}</Text> : null}
      {after ? <Text style={[styles.cardLine, dir.text, { color: colors.textSecondary }]}>{after}</Text> : null}
    </View>
  );
  if (section.state === 'locked') {
    return (
      <View style={[styles.card, { backgroundColor: colors.surface }]} testID={`lp-section-${section.number}`}>
        <View style={[styles.cardRow, { flexDirection: dir.row }]} accessible accessibilityLabel={label}>
          {badge}
          {words}
        </View>
        {onJump ? (
          <Pressable
            onPress={onJump}
            accessibilityRole="button"
            accessibilityLabel={t('coursemap.jump.label', { n: n(section.jumpTo?.number ?? section.units[0]!.number) })}
            testID="lp-section-jump"
            style={({ pressed }) => [styles.cardJump, { flexDirection: dir.row, borderColor: colors.primary, opacity: pressed ? pressedDim : 1 }, dir.rtl ? styles.cardJumpEnd : null]}
          >
            <Icon name="skip-forward" size={18} color={colors.primary} style={dir.flip} grows />
            <Text style={[styles.cardJumpText, { color: colors.primary }]}>{t('coursemap.jump.bubble')}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`lp-section-${section.number}`}
      style={({ pressed }) => [styles.card, { backgroundColor: colors.surface, opacity: pressed ? pressedDim : 1 }]}
    >
      <View style={[styles.cardRow, { flexDirection: dir.row }]}>
        {badge}
        {words}
        <Icon name={dir.rtl ? 'chevron-left' : 'chevron-right'} size={20} color={colors.textSecondary} grows />
      </View>
    </Pressable>
  );
}

/**
 * The unit being scrolled through, pinned to the top once its own heading has scrolled away, with the heading's
 * face. It drops in as the heading leaves, and as the next unit comes up its colour slides up over the last one's
 * (`duration.base`, transform only, native driver). Under Reduce Motion it appears and changes without moving.
 */
export function PinnedUnit({ unit, onRail }: { unit: UnitPlace; onRail?: () => void }): React.JSX.Element {
  const reduce = useReducedMotion();
  const arrive = useEnter(!reduce, 0, duration.base);
  const dropIn = { opacity: arrive, transform: [{ translateY: arrive.interpolate({ inputRange: [0, 1], outputRange: [-PIN_DROP, 0] }) }] };
  const slide = useAnimated(1);
  const [height, setHeight] = useState(0);
  // The previous unit, drawn under the new one while it slides in.
  const [from, setFrom] = useState<UnitPlace | null>(null);
  const last = useRef(unit);
  const turn = useEffectEvent(() => {
    const before = last.current;
    last.current = unit;
    if (before.unitId === unit.unitId) return;
    if (reduce) {
      setFrom(null);
      slide.setValue(1);
      return;
    }
    setFrom(before);
    slide.setValue(0);
    const run = timing(slide, 1, duration.base);
    run.start(({ finished }) => {
      if (finished) setFrom(null);
    });
    return () => run.stop();
  });
  // Only a new unit turns it, not a new object for the same one.
  useEffect(() => turn(), [unit.unitId, reduce]);
  const face = (u: UnitPlace, rail?: () => void, live = false) => (
    <UnitFace
      number={u.number}
      title={u.title}
      section={u.section}
      tone={u.tone}
      openGuide={u.openGuide}
      onRail={rail}
      onGo={live ? u.onGo : undefined}
      goLabel={u.goLabel}
    />
  );
  return (
    <Animated.View testID="lp-pinned-unit" style={dropIn}>
      <View style={styles.pinnedClip} onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)}>
        {from ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {face(from)}
          </View>
        ) : null}
        <Animated.View style={{ transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [height || 120, 0] }) }] }}>{face(unit, onRail, true)}</Animated.View>
      </View>
    </Animated.View>
  );
}

/** How far the pinned unit settles down as it arrives. */
const PIN_DROP = 6;

/**
 * The path while the course loads, its stops where the shared layout puts a new learner's (`openingStops`), so the
 * course drops into place.
 */
export function LessonPathSkeleton({ stops = 4 }: { stops?: number }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const [width, setWidth] = useState(() => (pageWidth() || PHONE_WIDTH) - 2 * layout.gutter);
  const sign = dir.row === 'row-reverse' ? -1 : 1;
  const opening = openingStops(stops);
  return (
    <View style={styles.units}>
      <View style={styles.unit}>
        <View style={[styles.pinLip, { backgroundColor: colors.surface }]}>
          <View style={[styles.pin, { flexDirection: dir.row, backgroundColor: colors.surface }]}>
            <View style={styles.pinWords}>
              <SkeletonText size={typography.sizes.text} width={112} />
              <SkeletonText size={typography.sizes.text} width="48%" />
            </View>
            <Skeleton width={MIN_TOUCH_TARGET} height={MIN_TOUCH_TARGET} radius={radii.pill} />
          </View>
        </View>
        <View style={[styles.path, styles.pathUnderHead, { height: opening.height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {opening.stops.map(({ x, y }, i) => (
            <Skeleton
              key={i}
              width={NODE}
              height={NODE}
              radius={radii.pill}
              style={[styles.stopSkeleton, { left: width / 2 + sign * x - NODE / 2, top: y - NODE / 2 }]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

/** How far the first road goes in under the heading above it. */
const UNDER_HEAD = spacing.md;

const styles = StyleSheet.create({
  stopSkeleton: { position: 'absolute' },
  units: { gap: spacing.sm },
  unit: { gap: 0 },
  divider: { alignItems: 'center', gap: spacing.ms, paddingHorizontal: spacing.xs, paddingVertical: spacing.md },
  hairline: { flex: 1, height: StyleSheet.hairlineWidth },
  // The words wrap within their share of the line rather than pushing the hairlines off it.
  dividerWords: { flexShrink: 1, maxWidth: '72%', alignItems: 'center', gap: 2 },
  dividerEyebrow: { ...sectionLabel, textAlign: 'center' },
  dividerTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  // The land runs under the page's gutters to the screen's edges.
  path: { position: 'relative', marginHorizontal: -layout.gutter },
  // And a little under the heading above.
  pathUnderHead: { marginTop: -UNDER_HEAD },
  eyebrow: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  pinLip: { borderRadius: radii.lg, paddingBottom: 4, zIndex: 2 },
  // The banner stands on its lip: room under the face for it, and the lip the face's shape, set that far down.
  bannerStand: { paddingBottom: BANNER_LIP, zIndex: 2 },
  bannerLip: { position: 'absolute', left: 0, right: 0, top: BANNER_LIP, bottom: 0, borderRadius: radii.lg },
  banner: { borderRadius: radii.lg, overflow: 'hidden', minHeight: 116, alignItems: 'stretch' },
  // The words at the top, the vignette below them at the far end.
  pin: { flex: 1, justifyContent: 'flex-start', paddingVertical: spacing.md, paddingHorizontal: spacing.md },
  // Against the seam and the banner's foot; the name keeps clear of it.
  pinArt: { position: 'absolute', bottom: 0 },
  pinArtEnd: { end: 0 },
  pinArtLeft: { left: 0 },
  pinTitleBeside: { paddingEnd: PIN_ART_ROOM },
  pinTitleBesideLeft: { paddingLeft: PIN_ART_ROOM },
  // The guide over the unit map, past the seam.
  pinActions: { flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 2, paddingHorizontal: spacing.xs },
  seamStart: { borderLeftWidth: 2 },
  seamEnd: { borderRightWidth: 2 },
  pinnedClip: { overflow: 'hidden', borderRadius: radii.lg },
  // Over the whole road, gutters too, under the open card (StopCard's zIndex and elevation are one higher).
  // Takes back the gap before it, so the road ends where it did.
  roadEnd: { marginTop: -spacing.sm },
  cardShade: { position: 'absolute', top: 0, bottom: 0, left: -layout.gutter, right: -layout.gutter, zIndex: 10, elevation: 7 },
  pinWords: { flex: 1, gap: 2 },
  pinTitle: { ...display(typography.sizes.title) },
  pinButton: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.ms },
  cardRow: { alignItems: 'center', gap: spacing.ms },
  cardBadge: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  cardBadgeNumber: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  cardWords: { flex: 1, gap: 2 },
  cardEyebrow: { ...sectionLabel },
  cardTitle: { ...display(typography.sizes.text) },
  cardLine: { fontSize: typography.sizes.text },
  cardJump: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: spacing.xs + 2,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 2,
  },
  cardJumpEnd: { alignSelf: 'flex-end' },
  cardJumpText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
