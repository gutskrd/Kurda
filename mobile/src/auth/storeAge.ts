/**
 * The age range the phone's app store gives for its account (expo-age-range), so nobody signs up older than their
 * store account says. Several US states have the stores share it and expect apps to honour it; asking is quiet and
 * optional, so an unknown range never stops anyone and the age they choose stays the only age Hevalo stores.
 *
 * On Android the same answer says how far a parent has approved the app's significant changes (storeConsent reads it).
 *
 * It is a native module, so it exists only in builds made after it was added: it is required lazily inside a try,
 * and a phone without it, or a store that shares nothing, gives null. The answer is kept for the run, so the
 * system's own question is asked at most once.
 */
import { Platform } from 'react-native';
import { MIN_SIGNUP_AGE } from '@kurda/shared';
import type { StepOutcome } from './guide/StepFlow';

/** The ages the store sorts its range by: the signup age, then the bands with their own rules. */
export const STORE_AGE_THRESHOLDS = [MIN_SIGNUP_AGE, 16, 18] as const;

/** What Android's store says of a supervised account's significant changes: approved, waiting or refused, and the effective date approved through. */
export interface PlayApproval {
  status: 'APPROVED' | 'PENDING' | 'DECLINED';
  through: number | null;
}

/** The store's range: the youngest and oldest the account may be, either end open; on Android, a parent's approval too. */
export interface StoreAgeRange {
  lower: number | null;
  upper: number | null;
  play?: PlayApproval;
}

export interface AgeRangeModule {
  isEligibleForAgeFeaturesAsync(): Promise<boolean | null>;
  requestAgeSignalsAccessAsync(): Promise<'SHARED' | 'NOT_SHARED' | 'VERIFICATION_REQUIRED' | null>;
  requestAgeRangeAsync(options: { threshold1: number; threshold2?: number; threshold3?: number }): Promise<{
    lowerBound: number | null;
    upperBound: number | null;
    significantChangeStatus?: string | null;
    significantChangeApprovalDate?: number | null;
  }>;
  /** iOS 26.4 and later: the rules the system says apply to this account; null before. */
  getRequiredRegulatoryFeaturesAsync?(): Promise<string[] | null>;
  /** iOS 26.4 and later: the system's own sheet telling an adult about a significant change. */
  showSignificantUpdateAcknowledgmentAsync?(description: string): Promise<void>;
}

let cachedModule: AgeRangeModule | null | undefined;

/** The store's age module, or null in a build without it. */
export function ageRangeModule(): AgeRangeModule | null {
  if (cachedModule === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cachedModule = require('expo-age-range') as AgeRangeModule;
    } catch {
      cachedModule = null;
    }
  }
  return cachedModule;
}

function asAge(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * Ask the store once. On iPhone only where the system says age rules apply, since elsewhere it would put a question
 * to everyone for nothing; on Android only once the store says it shares the signal. A refusal, an error or a range
 * with neither end gives null.
 */
export async function askStoreAgeRange(module: AgeRangeModule | null = ageRangeModule(), os: string = Platform.OS): Promise<StoreAgeRange | null> {
  if (!module) return null;
  try {
    if (os === 'ios') {
      if ((await module.isEligibleForAgeFeaturesAsync()) !== true) return null;
    } else if (os === 'android') {
      if ((await module.requestAgeSignalsAccessAsync()) !== 'SHARED') return null;
    } else {
      return null;
    }
    const [threshold1, threshold2, threshold3] = STORE_AGE_THRESHOLDS;
    const answer = await module.requestAgeRangeAsync({ threshold1, threshold2, threshold3 });
    const play = playApproval(answer?.significantChangeStatus, answer?.significantChangeApprovalDate);
    const range: StoreAgeRange = { lower: asAge(answer?.lowerBound), upper: asAge(answer?.upperBound), ...(play ? { play } : {}) };
    return range.lower === null && range.upper === null && !play ? null : range;
  } catch {
    return null;
  }
}

function playApproval(status: unknown, date: unknown): PlayApproval | undefined {
  if (status !== 'APPROVED' && status !== 'PENDING' && status !== 'DECLINED') return undefined;
  return { status, through: typeof date === 'number' && Number.isFinite(date) ? date : null };
}

let asked: Promise<StoreAgeRange | null> | null = null;

/** The store's range for this run of the app, asked the first time it is wanted. */
export function storeAgeRange(): Promise<StoreAgeRange | null> {
  asked ??= askStoreAgeRange();
  return asked;
}

/** Asks the store again, for when a parent may have answered since. */
export function refreshStoreAgeRange(): Promise<StoreAgeRange | null> {
  asked = null;
  return storeAgeRange();
}

/**
 * The age the store says this account is under when `age` is above its range, or null when the age fits or the store
 * gave nothing. Only too old is refused: a younger answer only brings stricter rules.
 */
export function storeAgeLimit(age: number, range: StoreAgeRange | null): number | null {
  if (range?.upper == null) return null;
  return age > range.upper ? range.upper + 1 : null;
}

/** An age step's turn: on when the age fits the store's range, else back with the line `refuse` gives for its limit. */
export async function checkAgeWithStore(age: number | null, refuse: (limit: number) => string, range = storeAgeRange): Promise<StepOutcome> {
  const limit = age === null ? null : storeAgeLimit(age, await range());
  return limit === null ? { ok: true } : { ok: false, error: refuse(limit) };
}

/** For tests: forget the module and the answer, as a fresh start of the app would. */
export function resetStoreAge(): void {
  cachedModule = undefined;
  asked = null;
}
