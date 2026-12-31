/**
 * What this browser remembers about a learner's garden between visits: the day a welcome-back shower was shown, how
 * many visitors have been greeted and the last learning day whose news was told, each kept per learner. Storage can be missing or refuse a write, so every read and
 * write is guarded; without it the page still works and only greets again.
 */

const RAIN_KEY = 'hevalo_garden_rain_day';
const MET_KEY = 'hevalo_garden_visitors_greeted';
const TOLD_KEY = 'hevalo_garden_day_told';

/** The learner's own day as YYYY-MM-DD, in this browser's time zone. */
export function localDay(at: Date = new Date()): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Without storage the shower or the greeting may come once more; nothing else depends on it.
  }
}

/** Whether the shower for `day` has already played for this learner in this browser. */
export const rainShownOn = (who: string, day: string): boolean => read(`${RAIN_KEY}:${who}`) === day;

export const rememberRain = (who: string, day: string): void => write(`${RAIN_KEY}:${who}`, day);

/** How many visitors this browser has greeted in this learner's garden; 0 before the first. */
export function greetedCount(who: string): number {
  const n = Number(read(`${MET_KEY}:${who}`));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

export const rememberGreeted = (who: string, count: number): void => write(`${MET_KEY}:${who}`, String(count));

/** The last learning day whose news this browser told in this learner's garden; 0 before the first. */
export function toldDay(who: string): number {
  const n = Number(read(`${TOLD_KEY}:${who}`));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

export const rememberTold = (who: string, days: number): void => write(`${TOLD_KEY}:${who}`, String(days));
