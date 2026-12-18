/** A parent's OK for a significant change: where each learner stands, what the phone keeps, and asking. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const keychain = vi.hoisted(() => new Map<string, string>());
const age = vi.hoisted(() => ({ module: null as unknown, range: null as unknown }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => keychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    keychain.set(key, value);
  },
}));
vi.mock('../auth/storeAge', () => ({
  ageRangeModule: () => age.module,
  storeAgeRange: async () => age.range,
  refreshStoreAgeRange: async () => age.range,
}));
vi.mock('../../modules/hevalo-parent-ask', () => ({ parentAsk: null }));

import type { ParentAnswer, ParentAskModule } from '../../modules/hevalo-parent-ask';
import type { AgeRangeModule } from '../auth/storeAge';
import { APP_VERSION } from '../feedback/appInfo';
import type { SignificantChange } from './changes';
import {
  askParent,
  combine,
  compareVersions,
  consentFor,
  consentRevision,
  decide,
  emptySaved,
  gatherFacts,
  iosRules,
  loadSaved,
  noticeAdult,
  noticeDue,
  readSaved,
  resetStoreConsent,
  startStoreConsent,
  takeAnswer,
  type ConsentFacts,
} from './storeConsent';

const VOICE: SignificantChange = { id: 'voice', version: '9.0.0', effective: '2027-03-01', features: ['voice'], description: 'storeConsent.ask.body' };
const MAPS: SignificantChange = { id: 'maps', version: '9.1.0', effective: '2027-04-01', features: ['maps'], description: 'storeConsent.waiting.body' };
const MARCH_FIRST = Date.parse('2027-03-01T00:00:00Z');
const DAY = 86_400_000;

const IOS_MINOR: ConsentFacts = { os: 'ios', rules: { parent: true, adultNotice: false }, range: { lower: 13, upper: 15 } };
const saved = (over: Partial<ReturnType<typeof emptySaved>> = {}) => ({ ...emptySaved(), first: '1.0.0', ...over });

function fakeAge(features: string[] | null | Error, eligible: boolean | null = true): AgeRangeModule {
  return {
    isEligibleForAgeFeaturesAsync: vi.fn(async () => eligible),
    requestAgeSignalsAccessAsync: vi.fn(async () => 'SHARED' as const),
    requestAgeRangeAsync: vi.fn(async () => ({ lowerBound: 13, upperBound: 15 })),
    getRequiredRegulatoryFeaturesAsync: vi.fn(async () => {
      if (features instanceof Error) throw features;
      return features;
    }),
    showSignificantUpdateAcknowledgmentAsync: vi.fn(async () => undefined),
  };
}

function fakeAsk(over: { sends?: boolean; available?: boolean } = {}) {
  const listeners: ((answer: ParentAnswer) => void)[] = [];
  const module = {
    isAvailable: vi.fn(() => over.available ?? true),
    askAsync: vi.fn(async () => {
      if (over.sends === false) throw new Error('not sent');
      return 'question-1';
    }),
    addListener: vi.fn((_: 'onAnswer', listener: (answer: ParentAnswer) => void) => {
      listeners.push(listener);
      return { remove: vi.fn() };
    }),
  } satisfies ParentAskModule;
  return { module, answer: (a: ParentAnswer) => listeners.forEach((l) => l(a)) };
}

/** Lets the work a listener started (reading and writing the keychain) finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  keychain.clear();
  resetStoreConsent();
  age.module = fakeAge(['significantAppChangeRequiresParentalConsent']);
  age.range = { lower: 13, upper: 15 };
});
afterEach(() => vi.restoreAllMocks());

describe('compareVersions', () => {
  it('compares part by part as numbers, a missing part counting as nought', () => {
    expect(compareVersions('1.10.0', '1.9.3')).toBe(1);
    expect(compareVersions('1.2', '1.2.0')).toBe(0);
    expect(compareVersions('1.1.0', '1.2.0')).toBe(-1);
  });
});

describe('an iPhone learner', () => {
  it('is open where no rule asks for a parent, and for an adult', () => {
    expect(decide(VOICE, { ...IOS_MINOR, rules: null }, saved())).toBe('open');
    expect(decide(VOICE, { ...IOS_MINOR, rules: { parent: false, adultNotice: true } }, saved())).toBe('open');
    expect(decide(VOICE, { ...IOS_MINOR, range: { lower: 18, upper: null } }, saved())).toBe('open');
  });

  it('is open when the store says nothing of the age, as no parent could be asked', () => {
    expect(decide(VOICE, { ...IOS_MINOR, range: null }, saved())).toBe('open');
  });

  it('is open for someone whose first version already carried the change', () => {
    expect(decide(VOICE, IOS_MINOR, saved({ first: '9.0.0' }))).toBe('open');
    expect(decide(VOICE, IOS_MINOR, saved({ first: '9.2.1' }))).toBe('open');
  });

  it('asks a minor who had the app before, then waits, then follows the parent’s answer', () => {
    expect(decide(VOICE, IOS_MINOR, saved())).toBe('ask');
    expect(decide(VOICE, IOS_MINOR, saved({ asks: [{ id: 'q', changes: ['voice'] }] }))).toBe('waiting');
    expect(decide(VOICE, IOS_MINOR, saved({ approved: ['voice'] }))).toBe('open');
    expect(decide(VOICE, IOS_MINOR, saved({ declined: ['voice'] }))).toBe('declined');
  });
});

describe('an Android learner', () => {
  const android = (play?: NonNullable<ConsentFacts['range']>['play']): ConsentFacts => ({ os: 'android', rules: null, range: { lower: 13, upper: 15, play } });

  it('is open where the store reports no approval to wait for', () => {
    expect(decide(VOICE, android(), saved())).toBe('open');
    expect(decide(VOICE, { os: 'android', rules: null, range: null }, saved())).toBe('open');
  });

  it('is open once the parent has approved through the change’s date, a day either side of midnight', () => {
    expect(decide(VOICE, android({ status: 'APPROVED', through: MARCH_FIRST }), saved())).toBe('open');
    expect(decide(VOICE, android({ status: 'PENDING', through: MARCH_FIRST - DAY / 24 }), saved())).toBe('open');
  });

  it('waits while the parent has not approved it, and says so when they refused', () => {
    expect(decide(VOICE, android({ status: 'PENDING', through: null }), saved())).toBe('waiting');
    expect(decide(VOICE, android({ status: 'APPROVED', through: MARCH_FIRST - 3 * DAY }), saved())).toBe('waiting');
    expect(decide(VOICE, android({ status: 'DECLINED', through: MARCH_FIRST - 3 * DAY }), saved())).toBe('declined');
  });
});

describe('several changes and adults', () => {
  it('stands where the change furthest from open does', () => {
    expect(combine(['open', 'waiting'])).toBe('waiting');
    expect(combine(['waiting', 'ask'])).toBe('ask');
    expect(combine(['ask', 'declined', 'open'])).toBe('declined');
    expect(combine([])).toBe('open');
  });

  it('tells an adult once, only where the rules say so', () => {
    const adult: ConsentFacts = { os: 'ios', rules: { parent: true, adultNotice: true }, range: { lower: 18, upper: null } };
    expect(noticeDue(VOICE, adult, saved())).toBe(true);
    expect(noticeDue(VOICE, adult, saved({ noticed: ['voice'] }))).toBe(false);
    expect(noticeDue(VOICE, { ...adult, rules: { parent: true, adultNotice: false } }, saved())).toBe(false);
    expect(noticeDue(VOICE, { ...adult, range: { lower: 13, upper: 15 } }, saved())).toBe(false);
  });
});

describe('what the iPhone says applies', () => {
  it('reads the rules the system names', async () => {
    expect(await iosRules(fakeAge(['significantAppChangeRequiresParentalConsent']))).toEqual({ parent: true, adultNotice: false });
    expect(await iosRules(fakeAge(['significantAppChangeRequiresAdultNotification']))).toEqual({ parent: false, adultNotice: true });
    expect(await iosRules(fakeAge(['declaredAgeRangeRequired']))).toBeNull();
    expect(await iosRules(fakeAge([]))).toBeNull();
  });

  it('before the system names them, treats an account under age rules as one whose minors ask', async () => {
    expect(await iosRules(fakeAge(null, true))).toEqual({ parent: true, adultNotice: false });
    expect(await iosRules(fakeAge(null, false))).toBeNull();
    expect(await iosRules(fakeAge(null, null))).toBeNull();
  });

  it('reads an error or a missing module as no rules', async () => {
    expect(await iosRules(fakeAge(new Error('down')))).toBeNull();
    expect(await iosRules(null)).toBeNull();
  });

  it('asks for the age range only where a rule makes it matter', async () => {
    const range = vi.fn(async () => ({ lower: 13, upper: 15 }));
    expect(await gatherFacts('ios', fakeAge([]), range)).toEqual({ os: 'ios', rules: null, range: null });
    expect(range).not.toHaveBeenCalled();
    expect((await gatherFacts('ios', fakeAge(['significantAppChangeRequiresParentalConsent']), range)).range).toEqual({ lower: 13, upper: 15 });
    expect(await gatherFacts('web', fakeAge([]), range)).toEqual({ os: 'web', rules: null, range: null });
  });
});

describe('what the phone keeps', () => {
  it('reads back what it wrote and starts afresh from anything else', () => {
    const kept = saved({ approved: ['voice'], asks: [{ id: 'q', changes: ['maps'] }] });
    expect(readSaved(JSON.stringify(kept))).toEqual(kept);
    for (const raw of [null, '', 'not json', '42', '{"approved":"voice","asks":[{"changes":["x"]}]}']) {
      expect(readSaved(raw)).toEqual({ ...emptySaved(), approved: [], asks: [] });
    }
  });

  it('notes the first version this phone ran, once', async () => {
    expect((await loadSaved('ios')).first).toBe(APP_VERSION);
    resetStoreConsent();
    keychain.set('hevalo_store_consent_v1', JSON.stringify(saved({ first: '0.9.0' })));
    expect((await loadSaved('ios')).first).toBe('0.9.0');
  });

  it('keeps nothing on Android, where the store keeps the answers', async () => {
    expect(await loadSaved('android')).toEqual(emptySaved());
    expect(keychain.size).toBe(0);
  });
});

describe('a parent’s answer', () => {
  it('opens the changes its question carried, or closes them', () => {
    const asked = saved({ asks: [{ id: 'q', changes: ['voice'] }] });
    expect(takeAnswer(asked, { questionId: 'q', approved: true }, [VOICE, MAPS])).toEqual(saved({ approved: ['voice'] }));
    expect(takeAnswer(asked, { questionId: 'q', approved: false }, [VOICE, MAPS])).toEqual(saved({ declined: ['voice'] }));
  });

  it('covers every change not yet approved when the phone no longer knows the question', () => {
    const answered = takeAnswer(saved({ approved: ['voice'] }), { questionId: 'lost', approved: true }, [VOICE, MAPS]);
    expect(answered.approved).toEqual(['voice', 'maps']);
  });

  it('turns an earlier no into a yes', () => {
    const answered = takeAnswer(saved({ declined: ['voice'], asks: [{ id: 'q', changes: ['voice'] }] }), { questionId: 'q', approved: true }, [VOICE]);
    expect(answered).toEqual(saved({ approved: ['voice'] }));
  });
});

describe('asking and listening on iPhone', () => {
  it('reads nothing for a feature no change lists', async () => {
    expect(await consentFor([], 'ios')).toEqual({ state: 'open', notices: [] });
    expect(keychain.size).toBe(0);
  });

  it('sends one question for every change waiting, and the learner then waits', async () => {
    const { module } = fakeAsk();
    expect((await consentFor([VOICE], 'ios')).state).toBe('ask');
    const before = consentRevision();
    expect(await askParent((c) => `about ${c.id}`, 'ios', module, [VOICE, MAPS])).toBe(true);
    expect(module.askAsync).toHaveBeenCalledWith('about voice\nabout maps');
    expect(consentRevision()).toBe(before + 1);
    expect((await consentFor([VOICE, MAPS], 'ios')).state).toBe('waiting');
  });

  it('keeps the learner where they were when the question could not be sent', async () => {
    const { module } = fakeAsk({ sends: false });
    expect(await askParent((c) => c.id, 'ios', module, [VOICE])).toBe(false);
    expect((await consentFor([VOICE], 'ios')).state).toBe('ask');
    expect(await askParent((c) => c.id, 'ios', fakeAsk({ available: false }).module, [VOICE])).toBe(false);
    expect(await askParent((c) => c.id, 'android', fakeAsk().module, [VOICE])).toBe(false);
  });

  it('opens the change when the parent’s yes arrives, and keeps it', async () => {
    const { module, answer } = fakeAsk();
    startStoreConsent('ios', module, [VOICE]);
    await askParent((c) => c.id, 'ios', module, [VOICE]);
    answer({ questionId: 'question-1', approved: true });
    await settle();
    expect((await consentFor([VOICE], 'ios')).state).toBe('open');
    resetStoreConsent();
    expect((await consentFor([VOICE], 'ios')).state).toBe('open');
  });

  it('listens only while a change is listed, and still notes the first version', async () => {
    const { module } = fakeAsk();
    startStoreConsent('ios', module, []);
    await settle();
    expect(module.addListener).not.toHaveBeenCalled();
    expect(readSaved(keychain.get('hevalo_store_consent_v1') ?? null).first).toBe(APP_VERSION);
    startStoreConsent('android', module, [VOICE]);
    expect(module.addListener).not.toHaveBeenCalled();
  });

  it('shows an adult the system’s notice once it has gone through, and again after one that failed', async () => {
    const shows = fakeAge([]);
    await noticeAdult(VOICE, 'Voice rooms are new', shows);
    expect(shows.showSignificantUpdateAcknowledgmentAsync).toHaveBeenCalledWith('Voice rooms are new');
    expect((await loadSaved('ios')).noticed).toEqual(['voice']);
    const fails = fakeAge([]);
    vi.mocked(fails.showSignificantUpdateAcknowledgmentAsync!).mockRejectedValueOnce(new Error('dismissed'));
    await noticeAdult(MAPS, 'Maps are new', fails);
    expect((await loadSaved('ios')).noticed).toEqual(['voice']);
  });
});
