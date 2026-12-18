/**
 * A parent's OK before a supervised minor uses a significant change, where the law has the app stores ask (several
 * US states). A feature a change lists stays closed for such a learner until their parent says yes. On iPhone Hevalo
 * asks through the system (modules/hevalo-parent-ask) and keeps the answers on the phone; on Android the store asks
 * the parent by itself and says how far they have approved. A feature no change lists is never held, and nothing is
 * asked or read for it.
 */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { ADULT_AGE, DAY_MS } from '@kurda/shared';
import { parentAsk, type ParentAnswer, type ParentAskModule } from '../../modules/hevalo-parent-ask';
import { ageRangeModule, refreshStoreAgeRange, storeAgeRange, type AgeRangeModule, type StoreAgeRange } from '../auth/storeAge';
import { APP_VERSION } from '../feedback/appInfo';
import { SIGNIFICANT_CHANGES, type SignificantChange } from './changes';

/** Where a feature stands: being checked, open, closed until asked, asked and waiting, or refused by the parent. */
export type ConsentState = 'checking' | 'open' | 'ask' | 'waiting' | 'declined';

/** What the iPhone says applies to this account: a parent's OK for a minor, a notice for an adult. */
export interface StoreRules {
  parent: boolean;
  adultNotice: boolean;
}

export interface ConsentFacts {
  os: string;
  /** iPhone only; null where no such rule applies. */
  rules: StoreRules | null;
  range: StoreAgeRange | null;
}

/** What the iPhone keeps: the first version it ran, the parent's answers, adults told, and questions still out. */
export interface ConsentSaved {
  first: string | null;
  approved: string[];
  declined: string[];
  noticed: string[];
  asks: { id: string; changes: string[] }[];
}

const KEY = 'hevalo_store_consent_v1';
const CONSENT = 'significantAppChangeRequiresParentalConsent';
const NOTICE = 'significantAppChangeRequiresAdultNotification';

/** Compares dotted versions part by part as numbers, a missing part counting as 0. */
export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
}

function effectiveAt(change: SignificantChange): number {
  return Date.parse(`${change.effective}T00:00:00Z`);
}

function isMinor(range: StoreAgeRange | null): boolean {
  return range?.upper != null && range.upper < ADULT_AGE;
}

/**
 * Where one change stands for this learner. An account the store says nothing about is open: a parent can only be
 * asked for an account the store knows to be a minor's.
 */
export function decide(change: SignificantChange, facts: ConsentFacts, saved: ConsentSaved): ConsentState {
  if (facts.os === 'android') {
    const play = facts.range?.play;
    if (!play) return 'open';
    // Play's date can fall either side of midnight UTC; its changes are at least three days apart, so a day's leeway
    // cannot reach the change before.
    if (play.through !== null && play.through + DAY_MS > effectiveAt(change)) return 'open';
    return play.status === 'DECLINED' ? 'declined' : 'waiting';
  }
  if (facts.os !== 'ios' || !facts.rules?.parent || !isMinor(facts.range)) return 'open';
  if (saved.first !== null && compareVersions(saved.first, change.version) >= 0) return 'open';
  if (saved.approved.includes(change.id)) return 'open';
  if (saved.declined.includes(change.id)) return 'declined';
  return saved.asks.some((a) => a.changes.includes(change.id)) ? 'waiting' : 'ask';
}

const RANK: Record<ConsentState, number> = { open: 0, checking: 1, waiting: 2, ask: 3, declined: 4 };

/** A feature that several changes open stands where the furthest from open of them does. */
export function combine(states: readonly ConsentState[]): ConsentState {
  return states.reduce<ConsentState>((worst, s) => (RANK[s] > RANK[worst] ? s : worst), 'open');
}

/** Whether an adult must first see the system's notice of this change (iPhone, where the rules say so). */
export function noticeDue(change: SignificantChange, facts: ConsentFacts, saved: ConsentSaved): boolean {
  const lower = facts.range?.lower;
  return facts.os === 'ios' && facts.rules?.adultNotice === true && lower != null && lower >= ADULT_AGE && !saved.noticed.includes(change.id);
}

/**
 * The rules the iPhone says apply. From iOS 26.4 the system names them; before, an account where age rules apply at
 * all is treated as one whose minors ask. An error reads as no rules, as the store then says nothing either.
 */
export async function iosRules(module: AgeRangeModule | null): Promise<StoreRules | null> {
  if (!module) return null;
  try {
    const features = module.getRequiredRegulatoryFeaturesAsync ? await module.getRequiredRegulatoryFeaturesAsync() : null;
    if (Array.isArray(features)) {
      const rules = { parent: features.includes(CONSENT), adultNotice: features.includes(NOTICE) };
      return rules.parent || rules.adultNotice ? rules : null;
    }
    return (await module.isEligibleForAgeFeaturesAsync()) === true ? { parent: true, adultNotice: false } : null;
  } catch {
    return null;
  }
}

/** Reads what the store says, asking for the age range only where a rule makes it matter. */
export async function gatherFacts(os: string, module: AgeRangeModule | null, range: () => Promise<StoreAgeRange | null>): Promise<ConsentFacts> {
  if (os === 'ios') {
    const rules = await iosRules(module);
    return { os, rules, range: rules ? await range() : null };
  }
  return { os, rules: null, range: os === 'android' ? await range() : null };
}

export function emptySaved(): ConsentSaved {
  return { first: null, approved: [], declined: [], noticed: [], asks: [] };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** The kept record, from whatever the store held; anything unreadable starts afresh. */
export function readSaved(raw: string | null): ConsentSaved {
  try {
    const v = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    if (!v || typeof v !== 'object') return emptySaved();
    const asks = Array.isArray(v.asks)
      ? v.asks.flatMap((a: unknown) => {
          const ask = a as { id?: unknown; changes?: unknown } | null;
          return ask && typeof ask.id === 'string' ? [{ id: ask.id, changes: strings(ask.changes) }] : [];
        })
      : [];
    return {
      first: typeof v.first === 'string' ? v.first : null,
      approved: strings(v.approved),
      declined: strings(v.declined),
      noticed: strings(v.noticed),
      asks,
    };
  } catch {
    return emptySaved();
  }
}

/** Takes a parent's answer: to the changes that question carried, or, for a question this phone no longer knows, to all still open. */
export function takeAnswer(saved: ConsentSaved, answer: ParentAnswer, changes: readonly SignificantChange[]): ConsentSaved {
  const ask = saved.asks.find((a) => a.id === answer.questionId);
  const ids = ask ? ask.changes : changes.map((c) => c.id).filter((id) => !saved.approved.includes(id));
  const without = (list: string[]) => list.filter((id) => !ids.includes(id));
  return {
    ...saved,
    approved: answer.approved ? [...without(saved.approved), ...ids] : without(saved.approved),
    declined: answer.approved ? without(saved.declined) : [...without(saved.declined), ...ids],
    asks: saved.asks.filter((a) => a !== ask),
  };
}

// The record and the store's facts are read once per run and shared; a revision tells screens to look again.
let savedLoad: Promise<ConsentSaved> | null = null;
let factsLoad: Promise<ConsentFacts> | null = null;
let revision = 0;
const listeners = new Set<() => void>();

function changed(): void {
  revision += 1;
  for (const l of listeners) l();
}

export function subscribeConsent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function consentRevision(): number {
  return revision;
}

async function persist(saved: ConsentSaved): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(saved));
  } catch {
    // Kept in memory for this run; the next run asks again rather than guess.
  }
}

/**
 * The iPhone's record. The first read also notes the version this phone first ran, so a later change is never asked
 * about by someone who downloaded it already in. The keychain keeps it across a reinstall, as the store keeps the
 * download.
 */
export function loadSaved(os: string = Platform.OS): Promise<ConsentSaved> {
  if (os !== 'ios') return Promise.resolve(emptySaved());
  savedLoad ??= (async () => {
    let saved = emptySaved();
    try {
      saved = readSaved(await SecureStore.getItemAsync(KEY));
    } catch {
      // An unreadable keychain starts afresh.
    }
    if (saved.first === null) {
      saved.first = APP_VERSION;
      await persist(saved);
    }
    return saved;
  })();
  return savedLoad;
}

function loadFacts(os: string): Promise<ConsentFacts> {
  factsLoad ??= gatherFacts(os, ageRangeModule(), storeAgeRange);
  return factsLoad;
}

/** The changes that open `feature`. */
export function changesFor(feature: string, list: readonly SignificantChange[] = SIGNIFICANT_CHANGES): SignificantChange[] {
  return list.filter((c) => c.features.includes(feature));
}

/** Where a feature opened by `changes` stands now, and the changes an adult must first be told about. */
export async function consentFor(changes: readonly SignificantChange[], os: string = Platform.OS): Promise<{ state: ConsentState; notices: SignificantChange[] }> {
  if (!changes.length) return { state: 'open', notices: [] };
  const [facts, saved] = await Promise.all([loadFacts(os), loadSaved(os)]);
  return {
    state: combine(changes.map((c) => decide(c, facts, saved))),
    notices: changes.filter((c) => noticeDue(c, facts, saved)),
  };
}

/**
 * Asks the parent, once, about every change still waiting for them, so one answer covers them all. iPhone only; true
 * once the question is sent.
 */
export async function askParent(
  describe: (change: SignificantChange) => string,
  os: string = Platform.OS,
  module: ParentAskModule | null = parentAsk,
  list: readonly SignificantChange[] = SIGNIFICANT_CHANGES,
): Promise<boolean> {
  if (os !== 'ios' || !module?.isAvailable()) return false;
  const [facts, saved] = await Promise.all([loadFacts(os), loadSaved(os)]);
  const due = list.filter((c) => {
    const state = decide(c, facts, saved);
    return state === 'ask' || state === 'declined';
  });
  if (!due.length) return false;
  try {
    const id = await module.askAsync(due.map(describe).join('\n'));
    const ids = due.map((c) => c.id);
    saved.declined = saved.declined.filter((d) => !ids.includes(d));
    saved.asks = [...saved.asks, { id, changes: ids }];
    await persist(saved);
    changed();
    return true;
  } catch {
    return false;
  }
}

// Notices on screen now, so a screen drawn twice while one is up does not raise a second.
const showing = new Set<string>();

/** Shows an adult the system's notice of a change once; a notice that fails shows again next time. */
export async function noticeAdult(change: SignificantChange, description: string, module: AgeRangeModule | null = ageRangeModule()): Promise<void> {
  if (!module?.showSignificantUpdateAcknowledgmentAsync || showing.has(change.id)) return;
  showing.add(change.id);
  try {
    await module.showSignificantUpdateAcknowledgmentAsync(description);
    const saved = await loadSaved('ios');
    if (!saved.noticed.includes(change.id)) saved.noticed.push(change.id);
    await persist(saved);
  } catch {
    // Shown again the next time the feature opens.
  } finally {
    showing.delete(change.id);
  }
}

/** Reads the store and the record again, for when a parent may have answered since. */
export function checkAgain(): void {
  factsLoad = null;
  savedLoad = null;
  void refreshStoreAgeRange();
  changed();
}

/**
 * Starts at launch. On iPhone it notes the first version run and, while any change is listed, takes the parent's
 * answers, which the system keeps for the app until it listens.
 */
export function startStoreConsent(
  os: string = Platform.OS,
  module: ParentAskModule | null = parentAsk,
  list: readonly SignificantChange[] = SIGNIFICANT_CHANGES,
): () => void {
  if (os !== 'ios') return () => undefined;
  void loadSaved(os);
  if (!list.length || !module) return () => undefined;
  const sub = module.addListener('onAnswer', (answer) => {
    void (async () => {
      const next = takeAnswer(await loadSaved(os), answer, list);
      savedLoad = Promise.resolve(next);
      await persist(next);
      changed();
    })();
  });
  return () => sub.remove();
}

/** For tests: forget what this run read and kept. */
export function resetStoreConsent(): void {
  savedLoad = null;
  factsLoad = null;
  revision = 0;
  listeners.clear();
  showing.clear();
}
