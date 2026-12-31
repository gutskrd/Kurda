import { afterEach, describe, expect, it, vi } from 'vitest';
// The fire as its props: how big it burns and what it grows from.
vi.mock('../components/Fire', () => import('../test/fireProbe'));
import { act, render, screen } from '@testing-library/react';
import { RUN_MOMENT_MS, fireSizeToFit, runMoment } from '@kurda/shared';
import { I18nProvider } from '../i18n/I18nProvider';
import { PATTERNS, resetHaptics } from '../lib/haptics';
import { onLessonSound, resetLessonSounds } from '../lib/sounds';
import { RunLabel, RunMoment } from './Run';

/* A run of right answers grows the fire: the label burns at the run's stage, and a milestone grows into a new one. */

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const fire = (): HTMLElement => screen.getByTestId('fire');

describe('the run of right answers', () => {
  it('burns at the stage of the run beside its label', () => {
    const { rerender } = render(
      <I18nProvider>
        <RunLabel run={4} />
      </I18nProvider>,
    );
    expect(fire()).toHaveAttribute('data-stage', 'kindling');
    rerender(
      <I18nProvider>
        <RunLabel run={12} />
      </I18nProvider>,
    );
    expect(fire()).toHaveAttribute('data-stage', 'bigfire');
  });

  for (const [count, before, after] of [
    [5, 'kindling', 'campfire'],
    [10, 'campfire', 'bigfire'],
  ] as const) {
    it(`grows its fire from ${before} into ${after} at ${count} in a row, and holds until it has`, () => {
      vi.useFakeTimers();
      const onDone = vi.fn();
      render(
        <I18nProvider>
          <RunMoment count={count} onDone={onDone} />
        </I18nProvider>,
      );
      expect(fire()).toHaveAttribute('data-stage', after);
      expect(fire()).toHaveAttribute('data-from', before);
      act(() => vi.advanceTimersByTime(RUN_MOMENT_MS));
      expect(onDone).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(runMoment(count).ms - RUN_MOMENT_MS));
      expect(onDone).toHaveBeenCalledTimes(1);
    });
  }

  it('is heard as a flourish and felt once as it arrives, however long it stays', () => {
    vi.useFakeTimers();
    resetLessonSounds();
    resetHaptics();
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { ...navigator, vibrate });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    const heard: string[] = [];
    const stop = onLessonSound((s) => heard.push(s));
    try {
      const { rerender } = render(
        <I18nProvider>
          <RunMoment count={5} onDone={vi.fn()} />
        </I18nProvider>,
      );
      rerender(
        <I18nProvider>
          <RunMoment count={5} onDone={vi.fn()} />
        </I18nProvider>,
      );
      act(() => vi.advanceTimersByTime(runMoment(5).ms));
      expect(heard).toEqual(['run']);
      expect(vibrate.mock.calls).toEqual([[PATTERNS.celebrate]]);
    } finally {
      stop();
    }
  });

  it('draws every milestone fire framed, alike, so a longer run is a bigger fire, the biggest it grows still under the words', () => {
    const drawn = (count: number): HTMLElement => {
      const { unmount } = render(
        <I18nProvider>
          <RunMoment count={count} onDone={vi.fn()} />
        </I18nProvider>,
      );
      const one = fire().cloneNode() as HTMLElement;
      unmount();
      return one;
    };
    for (const count of [5, 20, 30]) {
      expect(drawn(count)).toHaveAttribute('data-framed', 'true');
      expect(Number(drawn(count).dataset.size)).toBeCloseTo(fireSizeToFit('blaze', 200, 200), 9);
    }
  });

  it('keeps the blaze as it is at 25 in a row, for about a second', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(
      <I18nProvider>
        <RunMoment count={25} onDone={onDone} />
      </I18nProvider>,
    );
    expect(fire()).toHaveAttribute('data-stage', 'blaze');
    expect(fire()).not.toHaveAttribute('data-from');
    act(() => vi.advanceTimersByTime(RUN_MOMENT_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
