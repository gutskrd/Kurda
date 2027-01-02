// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

interface Given {
  moving: boolean;
  quick: boolean;
  ms: number;
  times: readonly number[];
  moves: readonly number[];
  fades: readonly number[];
  about: readonly number[];
}
const phone = vi.hoisted(() => ({ given: [] as Given[], own: true }));
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('../../modules/hevalo-endless', () => ({
  get EndlessView() {
    if (!phone.own) return null;
    return ({ children, ...given }: Given & { children?: React.ReactNode }) => {
      phone.given.push(given);
      return <div data-testid="own">{children}</div>;
    };
  },
}));
import { Animated } from 'react-native';
import { cleanup, render, screen } from '@testing-library/react';
import { Endless } from './Endless';
import { Endless as EndlessOnIphone } from './Endless.ios';
import { keyed, STEPS, thereAndBack, type Round } from './round';

const BOB: Round = { ms: 2000, at: (moment) => ({ y: -4 * thereAndBack(moment) }) };
const GLOW: Round = { ms: 1000, quick: true, at: (moment) => ({ opacity: 1 - moment / 2, scaleX: 1 + moment }) };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  phone.given = [];
  phone.own = true;
});

describe('an endless movement', () => {
  it('runs the app’s own loop while it is on, and lies as it was laid out at rest', () => {
    const begun = vi.spyOn(Animated, 'loop');
    const { rerender } = render(
      <Endless round={BOB} on={false} testID="part">
        <p>here</p>
      </Endless>,
    );
    expect(begun).not.toHaveBeenCalled();
    expect(screen.getByTestId('part').style.transform).toBe('');
    rerender(
      <Endless round={BOB} on testID="part">
        <p>here</p>
      </Endless>,
    );
    expect(begun).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('part').style.transform).toContain('translateY');
    expect(screen.getByTestId('part').contains(screen.getByText('here'))).toBe(true);
    rerender(<Endless round={BOB} on={false} testID="part" />);
    expect(screen.getByTestId('part').style.transform).toBe('');
  });

  it('is given to an iPhone whole, which moves it without the app', () => {
    const begun = vi.spyOn(Animated, 'loop');
    render(
      <EndlessOnIphone round={BOB} on about={[0.5, 1]}>
        <p>here</p>
      </EndlessOnIphone>,
    );
    expect(begun).not.toHaveBeenCalled();
    const [given] = phone.given;
    expect(given).toMatchObject({ moving: true, quick: false, ms: 2000, about: [0.5, 1], fades: [] });
    expect(given!.moves).toHaveLength(6 * (STEPS + 1));
    // Half way round it is at its highest: the last number of that step is how far down it lies.
    expect(given!.moves[6 * (STEPS / 2) + 5]).toBeCloseTo(-4, 9);
    expect(screen.getByTestId('own').contains(screen.getByText('here'))).toBe(true);
  });

  it('tells the iPhone how clear it is at each step only where it fades', () => {
    render(<EndlessOnIphone round={GLOW} on />);
    expect(phone.given[0]).toMatchObject({ quick: true, about: [0.5, 0.5] });
    expect(phone.given[0]!.fades).toHaveLength(STEPS + 1);
    expect(phone.given[0]!.fades[STEPS / 2]).toBeCloseTo(0.75, 9);
  });

  it('starts partway in where it is told to, on either phone', () => {
    const FALL = keyed(1000, [{ at: 0, y: 0 }, { at: 1, y: 40 }]);
    render(<EndlessOnIphone round={FALL} on phase={0.25} />);
    const { times, moves } = phone.given[0]!;
    expect(moves).toHaveLength(6 * times.length);
    expect([moves[5], moves[moves.length - 1]]).toEqual([10, 10]);
    render(<Endless round={FALL} on phase={0.25} testID="part" />);
    expect(screen.getByTestId('part').style.transform).toBe('translateY(10px)');
  });

  it('runs nothing for a part that only stands there', () => {
    const STANDS = keyed(1000, [{ at: 0, x: 0, opacity: 1 }, { at: 1, x: 0, opacity: 1 }]);
    const begun = vi.spyOn(Animated, 'loop');
    render(<Endless round={STANDS} on />);
    render(<EndlessOnIphone round={STANDS} on />);
    expect(begun).not.toHaveBeenCalled();
    expect(phone.given[0]!.moving).toBe(false);
  });

  it('goes by the app’s own loop in an iPhone build without the view', () => {
    phone.own = false;
    const begun = vi.spyOn(Animated, 'loop');
    render(<EndlessOnIphone round={BOB} on testID="part" />);
    expect(begun).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('part').style.transform).toContain('translateY');
  });
});
