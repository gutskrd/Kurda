// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
import { useState } from 'react';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { onHaptic, resetHaptics } from '../../feedback/haptics';
import { formatNumber } from '../../i18n/format';
import type { HapticEvent } from '../../feedback/hapticPacing';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { RULER, ageRange, offsetForAge } from './age';
import { AgeRuler } from './AgeRuler';

/*
 * The ruler: the age under the pointer follows the scroll a year at a time with a haptic tick, and a screen reader
 * meets one adjustable control. Before it is moved there is no age, only a dash and the invitation to slide.
 */

patchReactNativeWeb({ reduceMotion: true });
const TODAY = new Date('2026-11-04T12:00:00Z');
const range = ageRange(TODAY);

let felt: HapticEvent[] = [];
let stop: () => void = () => undefined;
const changes: number[] = [];

beforeEach(() => {
  resetHaptics();
  felt = [];
  changes.length = 0;
  stop = onHaptic((e) => felt.push(e));
});
afterEach(() => {
  stop();
  cleanup();
});

function Ruler({ start = 20 }: { start?: number | null }) {
  const [age, setAge] = useState<number | null>(start);
  return (
    <AgeRuler
      value={age}
      onChange={(next) => {
        changes.push(next);
        setAge(next);
      }}
      now={TODAY}
    />
  );
}

/** The ruler scrolled to `x` points. */
function scrollTo(x: number): void {
  act(() => {
    fireEvent.scroll(screen.getByTestId('age-ruler-scroll'), { target: { scrollLeft: x } });
  });
}

describe('AgeRuler', () => {
  it('runs the way the reading goes: mirrored in Arabic, with its numbers turned back to read', async () => {
    localStorage.setItem('kurda_locale_v1', 'ar');
    try {
      renderWithProviders(<Ruler />);
      await act(async () => undefined);
      const scroll = screen.getByTestId('age-ruler-scroll');
      expect(getComputedStyle(scroll).transform).toContain('scaleX(-1)');
      expect(getComputedStyle(within(scroll).getAllByText(formatNumber(20, 'ar'))[0]!).transform).toContain('scaleX(-1)');
      cleanup();
    } finally {
      localStorage.setItem('kurda_locale_v1', 'en');
    }
    renderWithProviders(<Ruler />);
    await act(async () => undefined);
    expect(getComputedStyle(screen.getByTestId('age-ruler-scroll')).transform).not.toContain('scaleX(-1)');
  });

  it('shows the age large, with the unit under it, and a numbered tick every ten years', () => {
    renderWithProviders(<Ruler />);
    expect(screen.getByTestId('age-ruler-number').textContent).toBe('20');
    expect(screen.getByText('years old')).toBeTruthy();
    // The numbers under the tall ticks, every ten years to the oldest.
    for (let age = 10; age <= range.max; age += 10) expect(screen.getAllByText(String(age)).length).toBeGreaterThan(0);
    expect(screen.queryByText('15')).toBeNull();
  });

  it('is one adjustable control to a screen reader, saying the age', () => {
    renderWithProviders(<Ruler />);
    const slider = screen.getByRole('slider');
    expect(slider.getAttribute('aria-valuemin')).toBe(String(range.min));
    expect(slider.getAttribute('aria-valuemax')).toBe(String(range.max));
    expect(slider.getAttribute('aria-valuenow')).toBe('20');
    expect(slider.getAttribute('aria-valuetext')).toBe('20 years old');
    // The ticks themselves are not read: the control says it all.
    expect(screen.getByTestId('age-ruler-ticks').getAttribute('aria-hidden')).toBe('true');
  });

  it('follows the scroll a year at a time, counting the number up and ticking in the hand', () => {
    renderWithProviders(<Ruler />);
    scrollTo(offsetForAge(34, range.min));
    expect(changes).toEqual([34]);
    expect(screen.getByTestId('age-ruler-number').textContent).toBe('34');
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('34');
    expect(felt).toEqual(['select']);
  });

  it('lands between two ticks on the nearer year, and says nothing for a scroll that stays on the same one', async () => {
    renderWithProviders(<Ruler />);
    scrollTo(offsetForAge(20, range.min) + RULER.tick * 0.3);
    expect(changes).toEqual([]);
    // A second move straight after the first is read when the scroll comes to rest.
    scrollTo(offsetForAge(20, range.min) + RULER.tick * 0.7);
    await waitFor(() => expect(changes).toEqual([21]));
  });

  it('never says an age off the ends of the ruler', () => {
    renderWithProviders(<Ruler />);
    scrollTo(1e6);
    expect(changes).toEqual([range.max]);
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe(`${range.max} years old`);
  });

  it('starts with no age: a dash for the number, the invitation to slide, and nothing said as chosen', () => {
    renderWithProviders(<Ruler start={null} />);
    expect(screen.getByTestId('age-ruler-number').textContent).toBe('–');
    expect(screen.getByTestId('age-ruler-unit').textContent).toBe('Slide to your age');
    expect(screen.queryByText('years old')).toBeNull();
    const slider = screen.getByRole('slider');
    expect(slider.getAttribute('aria-valuenow')).toBeNull();
    expect(slider.getAttribute('aria-valuetext')).toBe('not chosen yet');
    expect(changes).toEqual([]);
  });

  it('chooses nothing while the scroll stays on the year it rests on, and the first year it moves to', async () => {
    renderWithProviders(<Ruler start={null} />);
    scrollTo(RULER.tick * 0.3);
    expect(changes).toEqual([]);
    expect(screen.getByTestId('age-ruler-number').textContent).toBe('–');
    scrollTo(offsetForAge(27, range.min));
    await waitFor(() => expect(changes).toEqual([27]));
    expect(screen.getByTestId('age-ruler-number').textContent).toBe('27');
    expect(screen.getByTestId('age-ruler-unit').textContent).toBe('years old');
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('27 years old');
  });

  it('says an age set from outside, as a screen reader’s swipe sets one', () => {
    const view = renderWithProviders(<AgeRuler value={20} onChange={() => undefined} now={TODAY} />);
    view.rerender(<AgeRuler value={21} onChange={() => undefined} now={TODAY} />);
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('21 years old');
    expect(screen.getByTestId('age-ruler-number').textContent).toBe('21');
  });
});
