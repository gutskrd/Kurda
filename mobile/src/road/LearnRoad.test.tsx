// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
const auth = vi.hoisted(() => ({
  user: null as null | { id: string; kind?: 'person' | 'child'; road?: unknown },
  client: { put: vi.fn() },
  keepRoad: vi.fn(),
}));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { DailyGoalStatus, RoadView } from '@kurda/shared';
import { onHaptic, setHapticDriver } from '../feedback/haptics';
import { TRANSLATIONS } from '../i18n/translations';
import { navigation, refocus } from '../play/testing/navigation';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { LearnRoad } from './LearnRoad';
import { noteRoadSealed, takeRoadSealed } from './sealMoment';

patchReactNativeWeb({ reduceMotion: true });
const en = TRANSLATIONS.en;

const road: RoadView = { name: 'Rojîn', title: null, dialect: 'kmr', for: 'family', level: 'new', when: null, sealedAt: '2026-11-30T10:00:00Z' };
const goal = { goal: 20, effectiveGoal: 20, earnedXp: 5, completed: false } as DailyGoalStatus;
const felt: string[] = [];
let quiet: () => void = () => undefined;
let restore: () => void = () => undefined;

beforeEach(() => {
  felt.length = 0;
  restore = setHapticDriver(() => undefined);
  quiet = onHaptic((e) => felt.push(e));
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  quiet();
  restore();
  navigation.navigate.mockReset();
  navigation.popTo.mockReset();
  auth.user = null;
  takeRoadSealed();
});

describe('the road at the head of Learn', () => {
  it('shows nothing until /me says whether there is a road, and never on a child’s profile', () => {
    auth.user = { id: 'u1' };
    const view = renderWithProviders(<LearnRoad goal={goal} onSaved={() => undefined} />);
    expect(view.container.textContent).toBe('');
    auth.user = { id: 'c1', kind: 'child', road: null };
    view.rerender(<LearnRoad goal={goal} onSaved={() => undefined} />);
    expect(view.container.textContent).toBe('');
  });

  it('invites someone without a road to build one, over the app', async () => {
    auth.user = { id: 'u1', road: null };
    renderWithProviders(<LearnRoad goal={goal} onSaved={() => undefined} />);
    fireEvent.click(await screen.findByTestId('road-invite-go'));
    expect(navigation.navigate).toHaveBeenCalledWith('RoadBuilder');
  });

  it('shows the road with its goal, and opens it to change once the goal is known', async () => {
    auth.user = { id: 'u1', road };
    const view = renderWithProviders(<LearnRoad goal={null} onSaved={() => undefined} />);
    expect(screen.getByTestId('learn-road').textContent).toContain('Rojîn');
    expect(screen.queryByRole('button', { name: new RegExp(en['road.label']) })).toBeNull();
    view.rerender(<LearnRoad goal={goal} onSaved={() => undefined} />);
    expect(screen.getByTestId('learn-road').textContent).toContain(en['road.goal.two']);
    await act(async () => {
      fireEvent.click(screen.getByTestId('learn-road'));
    });
    expect(await screen.findByTestId('road-sheet-save')).toBeTruthy();
  });

  it('presses the seal once for a road sealed a moment ago, and not on the next visit', async () => {
    auth.user = { id: 'u1', road };
    noteRoadSealed();
    renderWithProviders(<LearnRoad goal={goal} onSaved={() => undefined} />);
    await waitFor(() => expect(felt).toEqual(['celebrate']));
    await act(async () => {
      refocus();
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(felt).toEqual(['celebrate']);
  });

  it('tells someone who asked for Soranî that their lessons are Kurmancî for now, and opens the Soranî that is ready', async () => {
    auth.user = { id: 'u1', road: { ...road, dialect: 'ckb' } };
    renderWithProviders(<LearnRoad goal={goal} onSaved={() => undefined} />);
    expect(await screen.findByRole('heading', { name: en['learn.sorani.title'] })).toBeTruthy();
    fireEvent.click(screen.getByTestId('sorani-note-letters'));
    expect(navigation.navigate).toHaveBeenCalledWith('Alphabet', { script: 'ckb' });
    fireEvent.click(screen.getByTestId('sorani-note-stories'));
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Learn', params: { view: 'stories' } });
    fireEvent.click(screen.getByTestId('sorani-note-games'));
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Learn', params: { view: 'games' } });

    // Put away, it stays away on this phone.
    fireEvent.click(screen.getByTestId('sorani-note-hide'));
    expect(screen.queryByTestId('sorani-note')).toBeNull();
    cleanup();
    renderWithProviders(<LearnRoad goal={goal} onSaved={() => undefined} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('sorani-note')).toBeNull();
  });

  it('says nothing of Soranî to a Kurmancî learner', async () => {
    auth.user = { id: 'u1', road };
    renderWithProviders(<LearnRoad goal={goal} onSaved={() => undefined} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('sorani-note')).toBeNull();
  });

  it('presses the seal when the road arrives while Learn is already in view', async () => {
    auth.user = { id: 'u1', road: null };
    const view = renderWithProviders(<LearnRoad goal={goal} onSaved={() => undefined} />);
    noteRoadSealed();
    auth.user = { id: 'u1', road };
    view.rerender(<LearnRoad goal={goal} onSaved={() => undefined} />);
    await waitFor(() => expect(felt).toEqual(['celebrate']));
  });

  it('opens the road’s sheet once when asked, as Home’s welcome back does, but only once the goal it changes is known', async () => {
    auth.user = { id: 'u1', road };
    const shown = vi.fn();
    const view = renderWithProviders(<LearnRoad goal={null} onSaved={() => undefined} edit onEditShown={shown} />);
    await new Promise((r) => setTimeout(r, 10));
    expect(shown).not.toHaveBeenCalled();
    view.rerender(<LearnRoad goal={goal} onSaved={() => undefined} edit onEditShown={shown} />);
    expect(await screen.findByTestId('road-sheet')).toBeTruthy();
    expect(shown).toHaveBeenCalledOnce();
  });
});
