import { useEffect, useState } from 'react';
import { isSoraniDialect } from '@kurda/shared';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * Which Kurdish the learner is learning: the one they chose for their road, else the variety of the course on their
 * path. Learn knows the course, since it reads every course and picks the one the path shows, so it records it here as
 * the path settles; the road's choice comes first because a Soranî learner walks the Kurmancî road until Soranî has one.
 * Anything that speaks to the learner in their Kurdish (games, an empty group chat's greetings) reads it. Both are kept
 * on this device for the next launch; Kurmancî until either says otherwise.
 */
export type CourseScript = 'kmr' | 'ckb';

const KEY = 'hevalo.course-dialect.v1';
const ROAD_STORE = 'hevalo.road-dialect.v1';
let known: CourseScript | null = null;
/** undefined until read from this device or said */
let road: CourseScript | null | undefined;

const isScript = (v: unknown): v is CourseScript => v === 'kmr' || v === 'ckb';

/** Learn's word on the course it shows, by that course's `dialect`. */
export function rememberCourseDialect(dialect: string | null | undefined, store: DeviceStore = deviceStore): void {
  if (!dialect) return;
  const next: CourseScript = isSoraniDialect(dialect) ? 'ckb' : 'kmr';
  if (next === known) return;
  known = next;
  void store.set(KEY, next);
}

/** The Kurdish chosen for the road (road/RoadDraftApplier keeps it in step with the account); not sure forgets it. */
export function rememberRoadDialect(dialect: string | null | undefined, store: DeviceStore = deviceStore): void {
  const next = isScript(dialect) ? dialect : null;
  if (next === road) return;
  road = next;
  void (next ? store.set(ROAD_STORE, next) : store.remove(ROAD_STORE));
}

/** The learner's Kurdish: the road's choice, else what Learn last said, else what this device kept, else Kurmancî. */
export function useCourseDialect(store: DeviceStore = deviceStore): CourseScript {
  const [script, setScript] = useState<CourseScript>(road ?? known ?? 'kmr');
  useEffect(() => {
    if (known && road !== undefined) return;
    let live = true;
    void Promise.all([store.get(KEY), store.get(ROAD_STORE)]).then(([saved, chosen]) => {
      if (!live) return;
      if (road === undefined) road = isScript(chosen) ? chosen : null;
      if (!known && isScript(saved)) known = saved;
      setScript(road ?? known ?? 'kmr');
    });
    return () => {
      live = false;
    };
  }, [store]);
  return road ?? known ?? script;
}

/** Forget what was learnt, between tests. */
export function resetCourseDialect(): void {
  known = null;
  road = undefined;
}
