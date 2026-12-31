import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  numberText,
  PATH_GEOMETRY,
  PATH_START_WORDS,
  TOPIC_STARS,
  continues,
  hevaloEats,
  isSoraniDialect,
  lessonPath,
  localeDir,
  mascotSpot,
  pathLand,
  pathScene,
  type LessonPath as Path,
} from '@kurda/shared';
import { SpeakingCharacter } from '../characters/SpeakingCharacter';
import { useApiGet, type ApiState } from '../lib/useApi';
import { useMediaQuery } from '../lib/useMediaQuery';
import { Sheet } from '../components/Sheet';
import { ArrowIcon } from '../components/icons';
import { ErrorState } from '../components/states';
import { CourseMapSkeleton } from '../components/skeletons';
import { useLocale, useT } from '../i18n/I18nProvider';
import { CourseHeader } from './CourseHeader';
import { GuideSheet } from './GuideSheet';
import { JumpSheet } from './JumpSheet';
import { TopicBar } from './PathRing';
import { WaxSeal } from './PathScene';
import { SectionCard, UnitDivider, UnitPin, levelWords, useUnitAtTop } from './PathSections';
import { MilestoneArt, StopArt, UnitLandmark, UnitRail, UnitScenery, UpcomingUnit, useUnitsOnScreen, useWidth, type RailSection } from './PathWorld';
import { Glyph, MELT, goes, lessonHref, stopClass, stopLook, useStopLabel, type Unit } from './pathStops';
import { STEP, barNow, drawnAs, usePathReturn, usePathStamps, useRisenUnits, waxNow, type ReturnMoment } from './pathVisits';
import { StopCard } from './StopCard';
import { useDarkPage } from '../theme/useDarkPage';
import { preloadLesson } from './preloadLesson';
import type { CourseMap as Map, CourseSummary, PracticeDue, SkillNode } from './types';
import './path.css';

const { node: NODE } = PATH_GEOMETRY;

/**
 * Hevalo beside the current stop (shared `mascotSpot`), never on the line. A tap opens the stop's card; he cheers when a
 * return shows a skill finished or opened. He is decorative and out of the reading order, and hidden on the narrowest
 * screens.
 */
function PathMascot({ x, y, flip, cheer, onPress }: { x: number; y: number; flip: boolean; cheer: boolean; onPress: () => void }): React.JSX.Element {
  return (
    <li className="lp-mascot" aria-hidden="true" style={{ top: y, '--mx': `${x}px` } as React.CSSProperties}>
      <SpeakingCharacter speaker="hevalo" audio={null} crop="full" size={MASCOT_SIZE} decorative mirrored={flip} reaction={cheer ? 'cheer' : null} onPress={onPress} />
    </li>
  );
}

/** Hevalo's size beside the path, in scale with the valley's trees and houses. */
const MASCOT_SIZE = 104;

/** A stamp waits this long on a plain visit, so the tile is seen as it was before it is stamped. */
const STAMP_SETTLE_MS = 450;
/** Room over a stop for the bubble standing on it, when the banner brings it to just under itself. */
const BUBBLE_ROOM = 56;

/** How long Learn waits before offering the test that finds the learner's place, so a road just sealed is seen first. */
const PLACE_AFTER_MS = 1400;

/** The section a stop is in, from 0; null for no stop. */
function sectionOf(path: Path<SkillNode>, key: string | null): number | null {
  if (!key) return null;
  const at = path.sections.findIndex((s) => s.units.some((u) => u.stops.some((p) => p.stop.key === key)));
  return at >= 0 ? at : null;
}

/** What a link to Learn may carry: `toLesson` brings the lesson to do now into view. */
export interface LearnState {
  toLesson?: boolean;
}

/**
 * A course's lesson path, on the course page (pages/CourseMap.tsx) and as Learn's home (pages/Learn.tsx), by
 * @kurda/shared's `lessonPath` as on the phone. One section shows at a time, with earlier and later ones as cards, under
 * a pinned heading naming the top unit. A return from a lesson plays what changed (`PATH_RETURN`), or simply redraws
 * under reduced motion. A later chapter that can be tested into offers its test on its first stop and on its section's
 * card (JumpSheet.tsx).
 */
export function CoursePath({
  courseId,
  showHeader = true,
  home = null,
  given,
  findPlace = null,
}: {
  courseId: string;
  showHeader?: boolean;
  home?: string | null;
  /**
   * What the caller already holds (Learn has the courses, maps and review count), so nothing is fetched again. A map
   * that failed there (`null`) is fetched here, so the path can say so and retry.
   */
  given?: { map: Map | null; courses: CourseSummary[]; due: ApiState<PracticeDue> };
  /**
   * For someone who said they read some Kurdish (shared `findsPlaceFirst`): once the path is drawn, the test into the
   * first later chapter opens by itself, after the road's seal has had its moment; `onOffered` records that it was.
   */
  findPlace?: { onOffered: () => void } | null;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const rtl = localeDir(locale) === 'rtl';
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const ownMap = useApiGet<Map>(given?.map ? null : `/courses/${encodeURIComponent(courseId)}/map`);
  const data = given?.map ?? ownMap.data;
  const { error, loading, reload } = ownMap;
  const ownDue = useApiGet<PracticeDue>(given ? null : '/practice/due');
  const due = given?.due ?? ownDue;
  const ownCourses = useApiGet<{ courses: CourseSummary[] }>(given ? null : '/courses');
  const courses = given ? { data: { courses: given.courses } } : ownCourses;
  const stopLabel = useStopLabel();
  const popId = useId();
  const dark = useDarkPage();
  const [railOpen, setRailOpen] = useState(false);

  const [openKey, setOpenKey] = useState<string | null>(null);
  const [guide, setGuide] = useState<{ skills: SkillNode[]; label: string } | null>(null);
  const [jumpTo, setJumpTo] = useState<Unit | null>(null);
  const [placing, setPlacing] = useState(false);
  const [away, setAway] = useState<'up' | 'down' | null>(null);
  const pathRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);

  // The review count decides where review sits, so the path waits once for it or its failure.
  const dueSettled = due.data !== null || due.error !== null;
  // Units that can be tested into are offered as such ("Jump here?", JumpSheet.tsx).
  const path = useMemo(() => (data && dueSettled ? lessonPath(data, { due: due.data?.due ?? 0, offerJumps: true }) : null), [data, dueSettled, due.data]);
  const width = useWidth(pathRef, path !== null);

  // What changed since the path was last drawn here, played as a return from a lesson.
  const { ret, step } = usePathReturn(path, courseId, reduceMotion);
  const playing = ret !== null && step !== null;
  const moment: ReturnMoment | null = playing ? { ret, step } : null;

  /*
   * The open section: one picked from its card; else, returning from a lesson, the one it was played in until the bubble
   * moves on, so finishing a section is seen; else the one the opening stop is in. A pick lasts until the learner moves
   * into another section.
   */
  const [picked, setPicked] = useState<number | null>(null);
  const [pickedFor, setPickedFor] = useState<number | null>(path?.section ?? null);
  if (path && pickedFor !== path.section) {
    setPickedFor(path.section);
    setPicked(null);
  }
  const was = playing ? ret.from : null;
  const focusKey = playing && step! < STEP.bubble && was ? was : (path?.focus ?? null);
  const movedOn = ret !== null && ret.changes.current !== null && (!playing || step! >= STEP.bubble);
  const playedIn = path && ret && !movedOn ? sectionOf(path, ret.changes.ring[0]?.key ?? ret.changes.finished[0] ?? null) : null;
  const open = path ? Math.min(path.sections.length - 1, picked ?? playedIn ?? sectionOf(path, focusKey) ?? path.section) : 0;
  const shown = path?.sections[open] ?? null;
  const named = (path?.sections.length ?? 0) > 1;
  const openUnits = useMemo(() => shown?.units ?? [], [shown]);
  const screen = useUnitsOnScreen(pathRef, openUnits);
  const atTop = useUnitAtTop(pathRef, openUnits);

  // Each unit rises the first time it can be seen; unseen units wait under the ground.
  const { risen, risenBefore } = useRisenUnits(screen.seen, reduceMotion, courseId);
  // The finished stops stamped in wax on this device, and those sealed in their moment on this visit.
  const { stamped, fresh, stampDone } = usePathStamps(path, courseId, reduceMotion);

  const nodeOf = useCallback((key: string | null): HTMLElement | null => {
    if (!key || !pathRef.current) return null;
    return pathRef.current.querySelector<HTMLElement>(`[data-stop="${key}"]`);
  }, []);

  /*
   * Opening: the current skill in the middle of the screen, or on a return the stop the lesson was played on, so a stop
   * replayed further back is seen taking its new apple; the page then follows the bubble only if there is a new current
   * skill. Learn opens at its top unless returning, with "Back to your lesson" when the stop is below.
   */
  useLayoutEffect(() => {
    if (!path || scrolled.current) return;
    scrolled.current = true;
    if (!showHeader && !ret) return;
    const played = ret ? (ret.changes.ring[0]?.key ?? ret.changes.finished[0] ?? ret.from) : null;
    nodeOf(played ?? path.focus)?.scrollIntoView?.({ block: 'center', behavior: reduceMotion || ret ? 'auto' : 'smooth' });
  }, [path, nodeOf, reduceMotion, ret, showHeader]);

  // The test that finds the learner's place: the nearest chapter a test can open.
  const placeTarget = path?.units.find((u) => u.jump) ?? null;
  const offerPlace = findPlace?.onOffered ?? null;
  const placeOffered = useRef(false);
  useEffect(() => {
    // A course with no test to offer leaves the offer for the road that has one.
    if (!offerPlace || !placeTarget || placeOffered.current) return;
    const timer = window.setTimeout(
      () => {
        placeOffered.current = true;
        offerPlace();
        setPlacing(true);
        setJumpTo(placeTarget);
      },
      reduceMotion ? 0 : PLACE_AFTER_MS,
    );
    return () => window.clearTimeout(timer);
  }, [offerPlace, placeTarget, reduceMotion]);

  const movesOn = (ret?.changes.current ?? null) !== null;
  useEffect(() => {
    if (step === STEP.bubble && movesOn && path?.focus) nodeOf(path.focus)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [step, movesOn, path, nodeOf]);

  // The way back to the current skill, shown only while it is off screen (in the open section).
  useEffect(() => {
    const el = nodeOf(path?.focus ?? null);
    if (!el || typeof IntersectionObserver === 'undefined') {
      setAway(null);
      return;
    }
    const io = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      setAway(entry.isIntersecting ? null : entry.boundingClientRect.top < 0 ? 'up' : 'down');
    });
    io.observe(el);
    return () => io.disconnect();
  }, [path, nodeOf, open]);

  // A card closes on Escape (back to its stop) and on a press anywhere else.
  useEffect(() => {
    if (!openKey) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      const key = openKey;
      setOpenKey(null);
      nodeOf(key)?.focus();
    };
    const onDown = (e: PointerEvent): void => {
      const target = e.target as Element | null;
      if (target?.closest('.lp-stop.is-open, .lp-mascot')) return;
      setOpenKey(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [openKey, nodeOf]);

  // An open card is one press from a lesson, so the lesson's code is fetched now.
  useEffect(() => {
    if (openKey) preloadLesson();
  }, [openKey]);

  // A press on the banner (`goToLesson`), and the stop it placed with its card already in view.
  const [seek, setSeek] = useState(0);
  const sought = useRef(0);
  const placedFor = useRef<string | null>(null);
  // An open card hanging below the screen is scrolled fully into view.
  useEffect(() => {
    if (!openKey) return;
    if (placedFor.current === openKey) {
      placedFor.current = null;
      return;
    }
    const card = document.getElementById(popId);
    card?.scrollIntoView?.({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [openKey, popId, reduceMotion]);

  // A unit picked on the rail: its section opens, and once drawn the page goes to it.
  const [goTo, setGoTo] = useState<string | null>(null);
  useEffect(() => {
    if (!goTo || !pathRef.current) return;
    const target = pathRef.current.querySelector<HTMLElement>(`[data-unit="${goTo}"]`) ?? pathRef.current.querySelector<HTMLElement>(`[data-holds~="${goTo}"]`);
    if (!target) return;
    setGoTo(null);
    target.scrollIntoView?.({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
    target.querySelector<HTMLElement>('.lp-node, .lp-scard')?.focus({ preventScroll: true });
  }, [goTo, open, reduceMotion]);

  /*
   * The banner's press: the stop to do now (with the road finished, the furthest point reached) with its card open,
   * its section opened first if another is. Once drawn, the stop comes to just under the banner, leaving the screen
   * below it for the card, so the card does not scroll itself as well.
   */
  useEffect(() => {
    if (seek === sought.current || !path?.focus) return;
    const el = nodeOf(path.focus);
    if (!el) return;
    sought.current = seek;
    const pin = pathRef.current?.querySelector<HTMLElement>('.lp-pin');
    const under = pin ? (parseFloat(getComputedStyle(pin).top) || 0) + pin.offsetHeight : 0;
    const top = window.scrollY + el.getBoundingClientRect().top - under - BUBBLE_ROOM;
    window.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
    placedFor.current = path.focus;
    setOpenKey(path.focus);
  }, [seek, open, path, nodeOf, reduceMotion]);

  /** Arrow keys move along the path (across, in reading order), Home and End to its ends. */
  const onPathKey = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const target = e.target as HTMLElement;
    if (!target.classList.contains('lp-node') || !pathRef.current) return;
    const nodes = [...pathRef.current.querySelectorAll<HTMLElement>('.lp-node')];
    const at = nodes.indexOf(target);
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    let next = -1;
    if (e.key === 'ArrowDown' || e.key === forward) next = Math.min(nodes.length - 1, at + 1);
    else if (e.key === 'ArrowUp' || e.key === back) next = Math.max(0, at - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = nodes.length - 1;
    if (next < 0) return;
    e.preventDefault();
    nodes[next]?.focus();
    nodes[next]?.scrollIntoView?.({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  const goToLesson = (): void => {
    if (!path?.focus) return;
    const at = sectionOf(path, path.focus);
    if (at !== null && at !== open) setPicked(at);
    setSeek((n) => n + 1);
  };
  const jump = (): void => {
    const el = nodeOf(path?.focus ?? null);
    el?.scrollIntoView?.({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    el?.focus({ preventScroll: true });
  };
  // Asked for from elsewhere (the daily view's "Go to Learn"), once per visit, even when Learn was already open.
  const location = useLocation();
  const asked = (location.state as LearnState | null)?.toLesson === true ? location.key : null;
  const answered = useRef<string | null>(null);
  useEffect(() => {
    if (!asked || !path || answered.current === asked) return;
    answered.current = asked;
    jump();
  });

  if ((loading && !data) || (data && !dueSettled)) return <CourseMapSkeleton header={showHeader} />;
  if (error || !data || !path || !shown) {
    return <ErrorState message={error ?? t('net.loadFailedBody')} onRetry={reload} />;
  }

  const list = courses.data?.courses ?? [];
  // The bubble over the stop to do now speaks the course's own dialect, whatever the reader's language.
  const startWords = PATH_START_WORDS[isSoraniDialect(list.find((c) => c.id === courseId)?.dialect) ? 'sorani' : 'kurmanji'];
  const current = path.current;
  const placedOf = (key: string | null): { unitId: string; x: number; y: number } | null => {
    for (const u of path.units) {
      const p = u.stops.find((s) => s.stop.key === key);
      if (p) return { unitId: u.unitId, x: p.x, y: p.y };
    }
    return null;
  };
  const sign = rtl ? -1 : 1;
  const unitOfCurrent = placedOf(current)?.unitId ?? null;
  const rail: RailSection[] = path.sections.map((s) => ({
    number: named ? s.number : null,
    level: levelWords(s.level)?.name ?? null,
    units: s.units.map((u) => ({ unitId: u.unitId, number: u.number, title: u.title, tone: u.tone, done: u.done, total: u.total, here: u.unitId === unitOfCurrent })),
  }));
  const toUnit = (unitId: string): void => {
    setRailOpen(false);
    const at = path.sections.findIndex((s) => s.units.some((u) => u.unitId === unitId));
    if (at >= 0 && at !== open && path.sections[at]!.state !== 'locked') setPicked(at);
    setGoTo(unitId);
  };

  // The next finished stop to stamp, one at a time down the road, once its unit is in view; under reduced motion none
  // is played, and each is simply stamped.
  const stampNext = (() => {
    if (reduceMotion || !stamped) return null;
    for (const unit of openUnits) {
      if (screen.seen && !screen.seen.has(unit.unitId)) continue;
      for (const { stop } of unit.stops) {
        const drawn = drawnAs(stop, moment);
        if (drawn.kind === 'skill' && drawn.state === 'done' && !stamped.has(drawn.key)) return drawn.key;
      }
    }
    return null;
  })();
  const cheer = playing && step! >= STEP.bubble && (ret.changes.finished.length > 0 || ret.changes.opened.length > 0);
  // The unit in the pinned heading: the one at the top of the window, in the open section.
  const pinUnit = openUnits.find((u) => u.unitId === atTop) ?? openUnits[0]!;

  return (
    <div className="lp">
      {showHeader && <CourseHeader data={data} courses={list} courseId={courseId} home={home} />}

      <div className="lp-world">
        <UnitRail sections={rail} onPick={toUnit} />
        <div className={`lp-map${playing ? ' is-returning' : ''}`} ref={pathRef} onKeyDown={onPathKey}>
          {path.sections.map((section, s) =>
            s !== open ? (
              <div key={section.key} className="lp-fold" data-holds={section.units.map((u) => u.unitId).join(' ')}>
                <SectionCard
                  section={section}
                  here={s === path.section}
                  onOpen={() => setPicked(s)}
                  onJump={section.jumpTo ? () => setJumpTo(section.jumpTo) : undefined}
                />
              </div>
            ) : (
              <div key={section.key} className="lp-open-section" data-testid="lp-section-open">
                <UnitPin
                  unit={pinUnit}
                  section={named ? pinUnit.section : null}
                  onGuide={pinUnit.guide.length > 0 ? () => setGuide({ skills: pinUnit.guide, label: t('coursemap.guideFor', { unit: pinUnit.title }) }) : undefined}
                  onRail={() => setRailOpen(true)}
                  onGo={goToLesson}
                  goLabel={path.current ? t('coursemap.jump') : t('coursemap.jumpEnd')}
                />
                {section.units.map((unit, index) => {
                  const land = pathLand(unit.number - 1);
                  const near = !screen.near || screen.near.has(unit.unitId);
                  const seen = !screen.seen || screen.seen.has(unit.unitId);
                  const waiting = !reduceMotion && screen.seen !== null && !risen.has(`${courseId}:${unit.unitId}`);
                  const rising = !reduceMotion && risen.has(`${courseId}:${unit.unitId}`) && !risenBefore.has(`${courseId}:${unit.unitId}`);
                  const mascotAt = playing && step! < STEP.bubble && was ? was : current;
                  const here = unit.stops.find((p) => p.stop.key === mascotAt);
                  const spot = here ? mascotSpot(here) : null;
                  const headingId = `lp-unit-${unit.unitId}`;
                  return (
                    <section
                      key={unit.unitId}
                      data-unit={unit.unitId}
                      className={`lp-unit lp-tone-${unit.tone}${seen ? ' is-seen' : ''}${waiting ? ' is-waiting' : ''}${rising ? ' is-rising' : ''}`}
                      aria-labelledby={headingId}
                    >
                      {index === 0 ? (
                        // The first unit is named by the pinned heading, so its own heading is for screen readers only.
                        <h2 className="sr-only" id={headingId}>
                          {named ? `${t('coursemap.section', { n: section.number })}, ` : ''}
                          {t('coursemap.unit', { n: unit.number })}, {unit.title}
                        </h2>
                      ) : (
                        <UnitDivider unit={unit} id={headingId} />
                      )}

                      {unit.stops.length > 0 && (
                        <ol className={`lp-path${index === 0 ? ' is-first' : ''}`} style={{ height: unit.height }}>
                          <UnitLandmark land={land} width={width} first={unit.stops[0]?.y} dark={dark} near={near} />
                          {/* In his apple's unit he eats it there instead (UnitScenery). */}
                          {spot && here && !hevaloEats(pathScene(unit.number - 1), here) && (
                            <PathMascot x={spot.x} y={spot.y} flip={sign * spot.x > sign * here.x} cheer={cheer} onPress={() => current && setOpenKey(current)} />
                          )}
                          <UnitScenery unit={unit} dark={dark} near={near} here={here ?? null} width={width} rtl={rtl} reduce={reduceMotion} />
                          {unit.stops.map(({ stop: real, x, y }, k) => {
                            const stop = drawnAs(real, moment);
                            const isOpen = openKey === stop.key;
                            const isCurrent = stop.kind === 'skill' && stop.state === 'current';
                            const finishing = playing && step! >= STEP.finish && ret.changes.finished.includes(stop.key);
                            const opening = playing && step! >= STEP.open && ret.changes.opened.includes(stop.key);
                            // A prize the lesson won: shut and wobbling as the skill pops, bursting open as the next opens.
                            const won = real.kind === 'trophy' ? real.earned : real.kind === 'story' ? real.open : false;
                            const wonNow = won && playing && unit.stops.some((p) => ret.changes.finished.includes(p.stop.key));
                            const wobbling = wonNow && step! >= STEP.finish && !(step! >= STEP.open);
                            const unlocking = wonNow && step! >= STEP.open;
                            const look = wonNow && step! < STEP.open ? (real.kind === 'story' ? 'storyLocked' : 'chest') : stopLook(stop);
                            // The milestone, the unit's last stop, stays slate until the moment its chapter is won.
                            const milestone = real.kind === 'story' || real.kind === 'trophy';
                            // On a return the bubble waits for its moment, then arrives at the new stop.
                            const bubble = isCurrent && (!playing || step! >= STEP.bubble);
                            const bar = stop.kind === 'skill' && stop.lessonsTotal > 0 ? barNow(stop, moment) : null;
                            // A finished topic is stamped: already, or now in its moment; until then it is its tile as before.
                            const stamping = stampNext === stop.key;
                            const isStamped = stop.kind === 'skill' && stop.state === 'done' && (reduceMotion || (stamped?.has(stop.key) ?? true));
                            const wax = stop.kind === 'skill' && isStamped && !stamping ? waxNow(stop, moment, fresh, reduceMotion) : null;
                            // A later chapter that can be tested into: its first stop offers the test rather than its card.
                            const jumpHere = unit.jumpKey === stop.key;
                            return (
                              <li
                                key={stop.key}
                                className={`lp-stop${isOpen ? ' is-open' : ''}${isCurrent && !playing ? ' is-here' : ''}`}
                                style={{ top: y - NODE / 2, '--x': `${x}px`, '--i': k } as React.CSSProperties}
                              >
                                {bubble && stop.kind === 'skill' && stop.launch && (
                                  <Link
                                    className={`lp-callout${playing ? ' is-arriving' : ''}`}
                                    to={lessonHref(stop.launch, data.course.id)}
                                    state={{ title: stop.skill.title, from: home }}
                                    aria-label={`${continues(stop) ? t('learn.continue') : t('learn.start')}: ${stop.skill.title}`}
                                  >
                                    <span lang={startWords === PATH_START_WORDS.sorani ? 'ckb' : 'ku'} dir="auto">
                                      {continues(stop) ? startWords.going : startWords.start}
                                    </span>
                                  </Link>
                                )}
                                {jumpHere && (
                                  // For the pointer only: the stop under it is the same offer, named for the keyboard and screen readers.
                                  <button type="button" className="lp-callout is-jump" tabIndex={-1} aria-hidden="true" onClick={() => setJumpTo(unit)}>
                                    {t('coursemap.jump.bubble')}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className={`lp-node ${stopClass(stop)}${isStamped ? ' is-stamped' : ''}${stamping ? ' is-stamping' : ''}${finishing ? ' is-finishing' : ''}${opening ? ' is-opening' : ''}${wobbling ? ' is-wobbling' : ''}${unlocking ? ' is-unlocking' : ''}${near ? ' is-drawn' : ''}`}
                                  data-stop={stop.key}
                                  style={
                                    stamping
                                      ? ({
                                          '--stamp-melt': `${(playing ? 0 : STAMP_SETTLE_MS) + MELT.at}ms`,
                                          '--stamp-melt-ms': `${MELT.ms}ms`,
                                        } as React.CSSProperties)
                                      : undefined
                                  }
                                  aria-label={jumpHere ? t('coursemap.jump.label', { n: numberText(unit.number, locale) }) : stopLabel(stop, unit)}
                                  aria-haspopup={jumpHere ? 'dialog' : undefined}
                                  aria-expanded={jumpHere ? undefined : isOpen}
                                  aria-controls={isOpen ? popId : undefined}
                                  onClick={() => (jumpHere ? setJumpTo(unit) : setOpenKey(isOpen ? null : stop.key))}
                                >
                                  {/* The bar is the topic in hand: the one to do now, or one a return is filling. */}
                                  {bar && near && stop.kind === 'skill' && (isCurrent || (playing && ret.changes.ring.some((r) => r.key === stop.key))) && (
                                    <TopicBar of={stop.lessonsTotal} filled={bar.filled} whole={bar.whole} from={bar.from} />
                                  )}
                                  <span className="lp-node-face">
                                    {milestone ? (
                                      <>
                                        <MilestoneArt won={won && !(wonNow && step! < STEP.open)} dark={dark} near={near} />
                                        <span className={`lp-milestone-num${won && !(wonNow && step! < STEP.open) ? ' is-won' : ''}`} aria-hidden="true">
                                          {numberText(unit.number, locale)}
                                        </span>
                                      </>
                                    ) : (
                                      <StopArt look={look} tone={unit.tone} dark={dark} near={near} />
                                    )}
                                    {/* Now and then a glint sweeps the stop to do now. */}
                                    {isCurrent && near && <span className="lp-shine" aria-hidden="true" />}
                                    <span className="lp-node-glyph">
                                      <Glyph stop={stop} />
                                    </span>
                                    {near && stop.kind === 'skill' && stop.state === 'done' && (isStamped || stamping) && (
                                      <WaxSeal
                                        stopKey={stop.key}
                                        dark={dark}
                                        apples={wax?.apples ?? Math.min(TOPIC_STARS, stop.rounds)}
                                        from={wax?.from ?? null}
                                        // Three apples turn its wax gold.
                                        gold={(wax?.apples ?? 0) >= TOPIC_STARS}
                                        warming={wax?.warming ?? false}
                                        worn={stop.finish === 'refresh'}
                                        live={!reduceMotion}
                                        pressing={stamping && !isStamped}
                                        delay={playing ? 0 : STAMP_SETTLE_MS}
                                        onStamped={stampDone}
                                      />
                                    )}
                                  </span>
                                </button>
                                {isOpen && (
                                  <div className={`lp-pop${goes(real) ? ' is-go' : ''}`} id={popId} role="group" aria-labelledby={`${popId}-title`}>
                                    <span className="lp-pop-arrow" aria-hidden="true" />
                                    <StopCard
                                      stop={real}
                                      unit={unit}
                                      courseId={data.course.id}
                                      home={home}
                                      review={due.data}
                                      titleId={`${popId}-title`}
                                      onTips={(skills, label) => {
                                        setOpenKey(null);
                                        setGuide({ skills, label });
                                      }}
                                    />
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </section>
                  );
                })}
              </div>
            ),
          )}
          {data.upcoming && <UpcomingUnit upcoming={data.upcoming} dark={dark} />}
        </div>
      </div>

      <Sheet open={railOpen} onClose={() => setRailOpen(false)} label={t('learn.openMap')} className="lp-rail-sheet">
        <h2 className="lp-guide-title">{t('learn.openMap')}</h2>
        <UnitRail sections={rail} onPick={toUnit} />
      </Sheet>

      {/* Not while a card is open, where it would cover the card's button. */}
      {away && path.focus && !openKey && (
        <button type="button" className="lp-jump" onClick={jump}>
          <span className={`lp-jump-arrow is-${away}`} aria-hidden="true">
            <ArrowIcon size={18} weight="bold" />
          </span>
          {path.current ? t('coursemap.jump') : t('coursemap.jumpEnd')}
        </button>
      )}

      <GuideSheet guide={guide} onClose={() => setGuide(null)} />
      <JumpSheet
        unit={jumpTo}
        courseId={data.course.id}
        from={home ?? `/app/learn/course/${encodeURIComponent(courseId)}`}
        lead={placing ? t('coursemap.jump.placeLead') : null}
        onClose={() => {
          setJumpTo(null);
          setPlacing(false);
        }}
      />
    </div>
  );
}
