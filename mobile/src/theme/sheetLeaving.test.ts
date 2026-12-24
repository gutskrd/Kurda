import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeSheets, leftAtOnce, sheetIsUp, sheetOnScreen, startLeaving, whenClear, whenNoSheet } from './sheetLeaving';

const frame = 20;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, frame));
  vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('one sheet at a time', () => {
  it('opens a frame later when nothing is leaving', () => {
    const open = vi.fn();
    whenClear(open);
    expect(open).not.toHaveBeenCalled();
    vi.advanceTimersByTime(frame);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('waits for a sheet that starts to leave in the same update, whichever spoke first', () => {
    const open = vi.fn();
    whenClear(open);
    const gone = startLeaving();
    vi.advanceTimersByTime(1000);
    expect(open).not.toHaveBeenCalled();
    gone();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('waits for the last of several, each counted once', () => {
    const open = vi.fn();
    const first = startLeaving();
    const second = startLeaving();
    whenClear(open);
    vi.advanceTimersByTime(frame);
    first();
    first();
    expect(open).not.toHaveBeenCalled();
    second();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('forgets one no longer wanted, before its frame or while it waits', () => {
    const early = vi.fn();
    whenClear(early)();
    vi.advanceTimersByTime(frame);
    const gone = startLeaving();
    const late = vi.fn();
    const cancel = whenClear(late);
    vi.advanceTimersByTime(frame);
    cancel();
    gone();
    expect(early).not.toHaveBeenCalled();
    expect(late).not.toHaveBeenCalled();
  });

  it('keeps what cannot stand over a sheet until none is on the screen', () => {
    const open = vi.fn();
    const off = sheetOnScreen();
    expect(sheetIsUp()).toBe(true);
    whenNoSheet(open);
    vi.advanceTimersByTime(1000);
    expect(open).not.toHaveBeenCalled();
    off();
    expect(sheetIsUp()).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('gives the system time for a sheet that was taken away at once', () => {
    const [page, cover] = [vi.fn(), vi.fn()];
    const off = sheetOnScreen();
    leftAtOnce();
    off();
    whenClear(page);
    whenNoSheet(cover);
    vi.advanceTimersByTime(300);
    expect(page).not.toHaveBeenCalled();
    expect(cover).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(page).toHaveBeenCalledTimes(1);
    expect(cover).toHaveBeenCalledTimes(1);
  });

  it('sends away the sheets on the screen, and none that has gone', () => {
    const [here, gone] = [vi.fn(), vi.fn()];
    const off = sheetOnScreen(here);
    sheetOnScreen(gone)();
    closeSheets();
    expect(here).toHaveBeenCalledTimes(1);
    expect(gone).not.toHaveBeenCalled();
    off();
  });
});
