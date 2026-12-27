/** Somebody's record with the team, in words: the figures a decision is weighed with, wherever one is made. */
import type { CaseSanctionView, RecordSpan, SafetyRecord } from '@kurda/shared';
import { sanctionHasDuration } from '@kurda/shared';
import { duration, shortDate } from './ui';

export interface RecordFigure {
  key: 'reports' | 'warnings' | 'removals' | 'mutes' | 'bans';
  /** over the number, on the page about the person */
  label: string;
  times: number;
  /** under the number: who, how long, what came of it */
  more: string[];
  /** in a sentence of facts: "banned twice (10 days in all)" */
  short: string;
  /** one is in force */
  now: boolean;
}

const often = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const inAll = (s: RecordSpan): string => (s.forever ? 'no end' : `${duration(s.seconds)}${s.times > 1 ? ' in all' : ''}`);
const spanFacts = (s: RecordSpan): string[] => (s.times === 0 ? [] : [...(s.now ? ['in force now'] : []), inAll(s), ...(s.lifted ? [`${s.lifted} lifted early`] : [])]);

/** The five figures, always in the same order, so the eye learns where each one is. */
export function recordFigures(r: SafetyRecord): RecordFigure[] {
  const outcome = [
    ...(r.upheld ? [`${r.upheld} led to action`] : []),
    ...(r.cleared ? [`${r.cleared} broke no rule`] : []),
  ];
  return [
    {
      key: 'reports',
      label: 'Reported',
      times: r.reports,
      more: r.reports ? [`by ${r.reporters} ${r.reporters === 1 ? 'person' : 'people'}`, ...outcome, ...(r.lastReportAt ? [`last ${shortDate(new Date(r.lastReportAt))}`] : [])] : [],
      short: `reported ${often(r.reports)}${r.upheld ? ` (${r.upheld} led to action)` : r.cleared === r.reports ? ' (no rule broken)' : ''}`,
      now: false,
    },
    { key: 'warnings', label: 'Warned', times: r.warnings, more: [], short: `warned ${often(r.warnings)}`, now: false },
    { key: 'removals', label: 'Taken down', times: r.removals, more: [], short: `${r.removals} taken down`, now: false },
    { key: 'mutes', label: 'Muted or limited', times: r.mutes.times, more: spanFacts(r.mutes), short: `muted ${often(r.mutes.times)} (${inAll(r.mutes)})`, now: r.mutes.now },
    { key: 'bans', label: 'Banned', times: r.bans.times, more: spanFacts(r.bans), short: `banned ${often(r.bans.times)} (${inAll(r.bans)})`, now: r.bans.now },
  ];
}

/** How long a mute or a ban was given for: "7 days", "No end"; null for what happens once. */
export function sanctionLength(s: Pick<CaseSanctionView, 'kind' | 'startsAt' | 'endsAt'>): string | null {
  if (!sanctionHasDuration(s.kind) && s.kind !== 'permanent_ban') return null;
  if (!s.endsAt) return 'No end';
  return duration((Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 1000);
}
