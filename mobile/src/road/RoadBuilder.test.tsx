// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../auth/guide/testing/navigation'));
const auth = vi.hoisted(() => ({
  client: { get: vi.fn(), put: vi.fn() },
  user: null as null | { id: string; displayName: string | null; road?: unknown },
  keepRoad: vi.fn(),
}));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { RoadView } from '@kurda/shared';
import { TRANSLATIONS } from '../i18n/translations';
import { memoryStore } from '../keyboard/deviceStore';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { heldRoadDraft, keepRoadDraft, setDraftStore } from './draft';
import { StepFlow } from '../auth/guide/StepFlow';
import { RoadBuilder, SEAL_MS, firstName, useRoadSteps } from './RoadBuilder';
import { takeRoadSealed } from './sealMoment';

patchReactNativeWeb({ reduceMotion: true });
const en = TRANSLATIONS.en;

const road: RoadView = { name: 'Rojîn', title: 'Rêya Malê', dialect: 'kmr', for: 'family', level: 'some', when: 'afternoon', sealedAt: '2026-11-30T10:00:00Z' };

beforeEach(() => {
  setDraftStore(memoryStore());
  auth.client.get.mockResolvedValue({ ok: true, data: { goal: 30 } });
});

afterEach(() => {
  cleanup();
  auth.client.get.mockReset();
  auth.client.put.mockReset();
  auth.keepRoad.mockReset();
  auth.user = null;
  takeRoadSealed();
});

async function turned(): Promise<void> {
  await waitFor(() => expect(document.querySelector('[data-testid^="slide-out"]')).toBeNull());
}

async function press(name: string): Promise<void> {
  await turned();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

async function choose(testID: string): Promise<void> {
  await turned();
  fireEvent.click(await screen.findByTestId(testID));
}

/** The road's questions as the first-run flow asks them, before there is an account to keep the road on. */
function Draft({ onSealed, onHaveAccount }: { onSealed: () => void; onHaveAccount?: () => void }) {
  const { steps } = useRoadSteps({ mode: 'draft', onHaveAccount });
  return <StepFlow steps={steps} onFinish={onSealed} />;
}

function held(): boolean {
  return screen.getByTestId('step-continue').getAttribute('aria-disabled') === 'true';
}

describe('building your own road', () => {
  it('holds each step until it is answered, then keeps the sealed road on the phone and moves on after the seal', async () => {
    const onSealed = vi.fn();
    renderWithProviders(<Draft onSealed={onSealed} />);
    expect(screen.getByText(en['start.dialect.title'])).toBeTruthy();
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['road.build.hello']);
    expect(held()).toBe(true);
    await choose('road-dialect-kmr');
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['road.dialect.kmrReply']);
    await press(en['common.continue']);
    await screen.findByText(en['landing.who.title']);
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['road.build.for']);
    expect(held()).toBe(true);
    await choose('road-for-self');
    expect(held()).toBe(false);
    await press(en['common.continue']);
    await screen.findByText(en['kurdishYou.title']);
    expect(held()).toBe(true);
    await choose('road-level-speak');
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['start.level.jump']);
    await press(en['common.continue']);
    await screen.findByText(en['start.goal.title']);
    await choose('road-goal-20');
    await press(en['common.continue']);
    await screen.findByTestId('road-when');
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['start.when.body']);
    expect(held()).toBe(true);
    await choose('road-when-dinner');
    await press(en['common.continue']);
    await screen.findByText(en['start.name.title']);
    expect(held()).toBe(true);
    fireEvent.change(screen.getByTestId('road-name'), { target: { value: 'Rojîn' } });
    await press(en['start.seal']);
    await waitFor(() => expect(heldRoadDraft()).toEqual({ name: 'Rojîn', title: null, dialect: 'kmr', for: 'self', level: 'talk', goal: 20, when: 'dinner' }));
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['start.sealed']);
    expect(onSealed).not.toHaveBeenCalled();
    await waitFor(() => expect(onSealed).toHaveBeenCalledTimes(1), { timeout: SEAL_MS + 1500 });
    expect(auth.client.put).not.toHaveBeenCalled();
  });

  it('turns back a name of nothing but spaces under the field', async () => {
    await keepRoadDraft({ name: 'Rojîn', title: null, dialect: 'kmr', for: 'self', level: 'new', goal: 10, when: 'bed' });
    renderWithProviders(<Draft onSealed={() => undefined} />);
    for (let i = 0; i < 5; i++) await press(en['common.continue']);
    await screen.findByText(en['start.name.title']);
    fireEvent.change(screen.getByTestId('road-name'), { target: { value: '   ' } });
    expect(held()).toBe(true);
    fireEvent.change(screen.getByTestId('road-name'), { target: { value: ' <b> ' } });
    await press(en['start.seal']);
    expect((await screen.findByTestId('step-error')).textContent).toBe(en['start.name.invalid']);
  });

  it('starts from a road kept earlier, so changing one thing never means choosing everything again', async () => {
    await keepRoadDraft({ name: 'Rojîn', title: 'Rêya Malê', dialect: 'kmr', for: 'partner', level: 'some', goal: 50, when: 'breakfast' });
    renderWithProviders(<Draft onSealed={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('road-dialect-kmr').getAttribute('aria-checked')).toBe('true'));
    await press(en['common.continue']);
    await waitFor(() => expect(screen.getByTestId('road-for-partner').getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['landing.who.reply.partner']);
    for (let i = 0; i < 3; i++) await press(en['common.continue']);
    await waitFor(() => expect(screen.getByTestId('road-when-breakfast').getAttribute('aria-checked')).toBe('true'));
    await press(en['common.continue']);
    await screen.findByText(en['start.name.title']);
    expect((screen.getByTestId('road-name') as HTMLInputElement).value).toBe('Rojîn');
    expect((screen.getByTestId('road-title') as HTMLInputElement).value).toBe('Rêya Malê');
  });

  it('tells someone who asks for Soranî plainly what their road holds, and helps someone not sure', async () => {
    renderWithProviders(<Draft onSealed={() => undefined} />);
    expect(screen.getByText('سڵاو! چۆنی؟')).toBeTruthy();
    expect(screen.getByText(en['road.dialect.unsureNote'])).toBeTruthy();
    await choose('road-dialect-ckb');
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['road.dialect.ckbReply']);
    await choose('road-dialect-unsure');
    expect(screen.getByTestId('speech-bubble').textContent).toBe(en['road.dialect.unsureReply']);
  });

  it('offers the way in for someone who already has an account', async () => {
    const onHaveAccount = vi.fn();
    renderWithProviders(<Draft onSealed={() => undefined} onHaveAccount={onHaveAccount} />);
    fireEvent.click(screen.getByTestId('road-have-account'));
    expect(onHaveAccount).toHaveBeenCalledTimes(1);
  });

  it('saves to the account at once, keeps the road in the session and marks the seal for Learn', async () => {
    auth.user = { id: 'u1', displayName: 'Rojîn Ehmed', road: null };
    auth.client.put.mockResolvedValue({ ok: true, data: { road, goal: { goal: 30 } } });
    renderWithProviders(<RoadBuilder onSealed={() => undefined} onExit={() => undefined} />);
    expect(screen.getByRole('button', { name: en['common.close'] })).toBeTruthy();
    await choose('road-dialect-kmr');
    await press(en['common.continue']);
    await choose('road-for-family');
    await press(en['common.continue']);
    await choose('road-level-voice');
    await press(en['common.continue']);
    // The goal they already keep is chosen for them.
    await waitFor(() => expect(screen.getByTestId('road-goal-30').getAttribute('aria-checked')).toBe('true'));
    await press(en['common.continue']);
    await choose('road-when-afternoon');
    await press(en['common.continue']);
    await screen.findByText(en['start.name.title']);
    expect((screen.getByTestId('road-name') as HTMLInputElement).value).toBe('Rojîn');
    await press(en['start.seal']);
    await waitFor(() =>
      expect(auth.client.put).toHaveBeenCalledWith('/me/road', { name: 'Rojîn', title: null, dialect: 'kmr', for: 'family', level: 'some', goal: 30, when: 'afternoon' }),
    );
    expect(auth.keepRoad).toHaveBeenCalledWith(road);
    expect(takeRoadSealed()).toBe(true);
    expect(heldRoadDraft()).toBeNull();
  });

  it('says a refused road under the field and stays on the name', async () => {
    auth.user = { id: 'u1', displayName: null, road };
    auth.client.put.mockResolvedValue({ ok: false, error: { kind: 'client', status: 400, code: 'INVALID_ROAD', message: 'bad' } });
    renderWithProviders(<RoadBuilder onSealed={() => undefined} onExit={() => undefined} />);
    for (let i = 0; i < 5; i++) await press(en['common.continue']);
    await screen.findByText(en['start.name.title']);
    await press(en['start.seal']);
    expect((await screen.findByTestId('step-error')).textContent).toBe(en['road.invalid']);
    expect(auth.keepRoad).not.toHaveBeenCalled();
    auth.client.put.mockResolvedValue({ ok: false, error: { kind: 'network', message: 'offline' } });
    await press(en['start.seal']);
    await waitFor(() => expect(screen.getByTestId('step-error').textContent).toBe(en['road.saveFailed']));
  });
});

describe('the first word of a display name', () => {
  it('is a starting point only when it makes a name', () => {
    expect(firstName('Rojîn Ehmed')).toBe('Rojîn');
    expect(firstName('  Azad  ')).toBe('Azad');
    expect(firstName('')).toBe('');
    expect(firstName(null)).toBe('');
    expect(firstName(undefined)).toBe('');
  });
});
