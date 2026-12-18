/** The app store's age range: when it is asked for, what an answer comes to, and the age step's turn with it. */
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
import { askStoreAgeRange, checkAgeWithStore, resetStoreAge, storeAgeLimit, storeAgeRange, STORE_AGE_THRESHOLDS } from './storeAge';

type FakeRange = { lowerBound: number | null; upperBound: number | null; significantChangeStatus?: string | null; significantChangeApprovalDate?: number | null };

function fakeModule(over: Partial<Record<'eligible' | 'access', unknown>> & { range?: FakeRange | Error } = {}) {
  return {
    isEligibleForAgeFeaturesAsync: vi.fn(async () => ('eligible' in over ? over.eligible : true) as boolean | null),
    requestAgeSignalsAccessAsync: vi.fn(async () => ('access' in over ? over.access : 'SHARED') as 'SHARED'),
    requestAgeRangeAsync: vi.fn(async () => {
      if (over.range instanceof Error) throw over.range;
      return over.range ?? { lowerBound: 13, upperBound: 15 };
    }),
  };
}

afterEach(() => resetStoreAge());

describe('askStoreAgeRange', () => {
  it('asks an iPhone where age rules apply, with the signup age and the teen bands', async () => {
    const module = fakeModule();
    expect(await askStoreAgeRange(module, 'ios')).toEqual({ lower: 13, upper: 15 });
    expect(module.requestAgeRangeAsync).toHaveBeenCalledWith({ threshold1: STORE_AGE_THRESHOLDS[0], threshold2: 16, threshold3: 18 });
  });

  it('puts no question to an iPhone where no age rules apply, or where the system cannot tell', async () => {
    for (const eligible of [false, null]) {
      const module = fakeModule({ eligible });
      expect(await askStoreAgeRange(module, 'ios')).toBeNull();
      expect(module.requestAgeRangeAsync).not.toHaveBeenCalled();
    }
  });

  it('keeps Android’s word on how far a parent has approved the significant changes', async () => {
    const range = { lowerBound: 13, upperBound: 15, significantChangeStatus: 'PENDING', significantChangeApprovalDate: 1_780_000_000_000 };
    expect(await askStoreAgeRange(fakeModule({ range }), 'android')).toEqual({ lower: 13, upper: 15, play: { status: 'PENDING', through: 1_780_000_000_000 } });
    const unknown = { lowerBound: 13, upperBound: 15, significantChangeStatus: 'SOMETHING_NEW', significantChangeApprovalDate: null };
    expect(await askStoreAgeRange(fakeModule({ range: unknown }), 'android')).toEqual({ lower: 13, upper: 15 });
    const dateless = { lowerBound: null, upperBound: null, significantChangeStatus: 'DECLINED', significantChangeApprovalDate: null };
    expect(await askStoreAgeRange(fakeModule({ range: dateless }), 'android')).toEqual({ lower: null, upper: null, play: { status: 'DECLINED', through: null } });
  });

  it('reads Android’s range only once the store says it shares it', async () => {
    expect(await askStoreAgeRange(fakeModule({ range: { lowerBound: 18, upperBound: null } }), 'android')).toEqual({ lower: 18, upper: null });
    for (const access of ['NOT_SHARED', 'VERIFICATION_REQUIRED', null]) {
      const module = fakeModule({ access });
      expect(await askStoreAgeRange(module, 'android')).toBeNull();
      expect(module.requestAgeRangeAsync).not.toHaveBeenCalled();
    }
  });

  it('gives nothing for a refusal, a missing module, the web, or a range with neither end', async () => {
    expect(await askStoreAgeRange(fakeModule({ range: new Error('declined') }), 'ios')).toBeNull();
    expect(await askStoreAgeRange(null, 'ios')).toBeNull();
    expect(await askStoreAgeRange(fakeModule(), 'web')).toBeNull();
    expect(await askStoreAgeRange(fakeModule({ range: { lowerBound: null, upperBound: null } }), 'android')).toBeNull();
  });

  it('gives nothing on a phone built before the module was added', async () => {
    expect(await storeAgeRange()).toBeNull();
  });
});

describe('storeAgeLimit', () => {
  it('names the age the account is under when the chosen age is above the range', () => {
    expect(storeAgeLimit(25, { lower: 13, upper: 15 })).toBe(16);
    expect(storeAgeLimit(13, { lower: null, upper: 12 })).toBe(13);
    expect(storeAgeLimit(18, { lower: 16, upper: 17 })).toBe(18);
  });

  it('lets an age inside the range, a younger one, or any age without an upper end through', () => {
    expect(storeAgeLimit(15, { lower: 13, upper: 15 })).toBeNull();
    expect(storeAgeLimit(9, { lower: 13, upper: 15 })).toBeNull();
    expect(storeAgeLimit(40, { lower: 18, upper: null })).toBeNull();
    expect(storeAgeLimit(40, null)).toBeNull();
  });
});

describe('checkAgeWithStore', () => {
  it('sends the age step back with the store’s limit, or lets it on', async () => {
    const refuse = (limit: number) => `under ${limit}`;
    expect(await checkAgeWithStore(30, refuse, async () => ({ lower: 13, upper: 15 }))).toEqual({ ok: false, error: 'under 16' });
    expect(await checkAgeWithStore(14, refuse, async () => ({ lower: 13, upper: 15 }))).toEqual({ ok: true });
    expect(await checkAgeWithStore(30, refuse, async () => null)).toEqual({ ok: true });
  });
});
