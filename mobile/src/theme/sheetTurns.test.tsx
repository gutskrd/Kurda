// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { SHEET_GAP_MS, SHEET_RANK, resetSheetTurns, useSheetTurn } from './sheetTurns';

afterEach(() => {
  cleanup();
  resetSheetTurns();
  vi.useRealTimers();
});

const closers: Record<string, () => void> = {};

/** Does something, then lets the sheets that said so in the same moment be decided between. */
async function settled<T>(change: () => T): Promise<T> {
  let out!: T;
  await act(async () => {
    out = change();
  });
  return out;
}

/** A sheet that wants the screen until it is closed. */
function Sheet({ name, rank }: { name: string; rank: number }): React.JSX.Element | null {
  const [open, setOpen] = useState(true);
  closers[name] = () => setOpen(false);
  return useSheetTurn(rank, open) ? <p>{name}</p> : null;
}

describe('sheets that open by themselves', () => {
  it('show one at a time, the most important first, the next a breath after the last has gone', async () => {
    vi.useFakeTimers();
    await settled(() => render(
      <>
        <Sheet name="badges" rank={SHEET_RANK.badges} />
        <Sheet name="reconsent" rank={SHEET_RANK.reconsent} />
        <Sheet name="keptStreak" rank={SHEET_RANK.keptStreak} />
      </>,
    ));
    expect(screen.getByText('reconsent')).toBeTruthy();
    expect(screen.queryByText('keptStreak')).toBeNull();
    expect(screen.queryByText('badges')).toBeNull();

    await settled(() => closers.reconsent!());
    // Not while the last one is still leaving.
    expect(screen.queryByText('keptStreak')).toBeNull();
    act(() => vi.advanceTimersByTime(SHEET_GAP_MS));
    expect(screen.getByText('keptStreak')).toBeTruthy();
    expect(screen.queryByText('badges')).toBeNull();

    await settled(() => closers.keptStreak!());
    act(() => vi.advanceTimersByTime(SHEET_GAP_MS));
    expect(screen.getByText('badges')).toBeTruthy();
  });

  it('leave what can as well be said another day until the app is next opened, once one has been up', async () => {
    vi.useFakeTimers();
    await settled(() => render(
      <>
        <Sheet name="refreshed" rank={SHEET_RANK.refreshed} />
        <Sheet name="update" rank={SHEET_RANK.update} />
      </>,
    ));
    expect(screen.getByText('update')).toBeTruthy();
    await settled(() => closers.update!());
    act(() => vi.advanceTimersByTime(SHEET_GAP_MS * 3));
    expect(screen.queryByText('refreshed')).toBeNull();
  });

  it('keeps one already up when a more important one arrives, and lets that one go next', async () => {
    vi.useFakeTimers();
    const { rerender } = await settled(() => render(<Sheet name="update" rank={SHEET_RANK.update} />));
    expect(screen.getByText('update')).toBeTruthy();
    await settled(() =>
      rerender(
        <>
          <Sheet name="update" rank={SHEET_RANK.update} />
          <Sheet name="warning" rank={SHEET_RANK.warning} />
        </>,
      ),
    );
    expect(screen.getByText('update')).toBeTruthy();
    expect(screen.queryByText('warning')).toBeNull();
    await settled(() => closers.update!());
    act(() => vi.advanceTimersByTime(SHEET_GAP_MS));
    expect(screen.getByText('warning')).toBeTruthy();
  });

  it('lets one that arrives just after another has closed wait until that one has gone', async () => {
    vi.useFakeTimers();
    const { rerender } = await settled(() => render(<Sheet name="warning" rank={SHEET_RANK.warning} />));
    await settled(() => closers.warning!());
    await settled(() =>
      rerender(
        <>
          <Sheet name="warning" rank={SHEET_RANK.warning} />
          <Sheet name="keptStreak" rank={SHEET_RANK.keptStreak} />
        </>,
      ),
    );
    expect(screen.queryByText('keptStreak')).toBeNull();
    act(() => vi.advanceTimersByTime(SHEET_GAP_MS));
    expect(screen.getByText('keptStreak')).toBeTruthy();
  });

  it('shows a sheet on its own at once', async () => {
    await settled(() => render(<Sheet name="warning" rank={SHEET_RANK.warning} />));
    expect(screen.getByText('warning')).toBeTruthy();
  });
});
