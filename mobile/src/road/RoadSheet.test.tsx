// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
const auth = vi.hoisted(() => ({ client: { put: vi.fn() }, keepRoad: vi.fn() }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { RoadView } from '@kurda/shared';
import { onHaptic, setHapticDriver } from '../feedback/haptics';
import { TRANSLATIONS } from '../i18n/translations';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { RoadSheet } from './RoadSheet';

patchReactNativeWeb({ reduceMotion: true });
const en = TRANSLATIONS.en;

const road: RoadView = { name: 'Rojîn', title: null, dialect: 'kmr', for: 'self', level: 'new', when: null, sealedAt: '2026-11-30T10:00:00Z' };
const felt: string[] = [];
let quiet: () => void = () => undefined;
let restore: () => void = () => undefined;

beforeEach(() => {
  felt.length = 0;
  restore = setHapticDriver(() => undefined);
  quiet = onHaptic((e) => felt.push(e));
});

afterEach(() => {
  cleanup();
  quiet();
  restore();
  auth.client.put.mockReset();
  auth.keepRoad.mockReset();
});

function open(props: { onSaved?: () => void; onClose?: () => void } = {}) {
  return renderWithProviders(
    <RoadSheet road={road} goal={20} visible onClose={props.onClose ?? (() => undefined)} onSaved={props.onSaved ?? (() => undefined)} />,
  );
}

async function save(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId('road-sheet-save'));
  });
}

describe('changing the road from Learn', () => {
  it('saves the whole road with the new goal and time of day, and hands the goal on', async () => {
    const changed: RoadView = { ...road, name: 'Rojîna', for: 'children', when: 'bed' };
    const goal = { goal: 30, effectiveGoal: 30, earnedXp: 0, completed: false };
    auth.client.put.mockResolvedValue({ ok: true, data: { road: changed, goal } });
    const onSaved = vi.fn();
    const onClose = vi.fn();
    open({ onSaved, onClose });
    fireEvent.change(screen.getByTestId('road-sheet-name'), { target: { value: 'Rojîna' } });
    fireEvent.click(screen.getByTestId('road-sheet-for-children'));
    fireEvent.click(screen.getByTestId('road-sheet-goal-30'));
    fireEvent.click(screen.getByTestId('road-sheet-when-bed'));
    expect(screen.getByTestId('road-sheet-card').textContent).toContain('Rojîna');
    await save();
    expect(auth.client.put).toHaveBeenCalledWith('/me/road', { name: 'Rojîna', title: null, dialect: 'kmr', for: 'children', level: 'new', goal: 30, when: 'bed' });
    expect(auth.keepRoad).toHaveBeenCalledWith(changed);
    expect(onSaved).toHaveBeenCalledWith(goal);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(felt).toContain('correct');
  });

  it('turns back an empty name without asking the server', async () => {
    const onClose = vi.fn();
    open({ onClose });
    fireEvent.change(screen.getByTestId('road-sheet-name'), { target: { value: '' } });
    await save();
    expect(screen.getByTestId('road-sheet-problem').textContent).toBe(en['road.invalid']);
    expect(auth.client.put).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(felt).toContain('error');
    // Typing again clears the line.
    fireEvent.change(screen.getByTestId('road-sheet-name'), { target: { value: 'R' } });
    expect(screen.queryByTestId('road-sheet-problem')).toBeNull();
  });

  it('says a refused road and a failed save apart, and stays open for both', async () => {
    const onClose = vi.fn();
    open({ onClose });
    auth.client.put.mockResolvedValue({ ok: false, error: { kind: 'client', status: 400, code: 'INVALID_ROAD', message: 'bad' } });
    await save();
    expect(screen.getByTestId('road-sheet-problem').textContent).toBe(en['road.invalid']);
    auth.client.put.mockResolvedValue({ ok: false, error: { kind: 'server', status: 503, message: 'down' } });
    await save();
    await waitFor(() => expect(screen.getByTestId('road-sheet-problem').textContent).toBe(en['road.saveFailed']));
    expect(auth.keepRoad).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
