// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { SheetSlot, useSlot } from './SheetSlot';

/* A sheet taken away by its page stands until it has slid off, and only then is its page told that it has gone. */

afterEach(cleanup);

let leave: () => void = () => undefined;
function Leaving(): React.JSX.Element {
  const { wanted, gone } = useSlot();
  leave = gone;
  return <p>{wanted ? 'open' : 'leaving'}</p>;
}

describe('a sheet’s slot', () => {
  it('keeps the sheet until it has gone and tells its page once, with what the page wants then', () => {
    const early = vi.fn();
    const late = vi.fn();
    const { rerender } = render(<SheetSlot onGone={early}>{<Leaving />}</SheetSlot>);
    expect(screen.getByText('open')).toBeTruthy();
    rerender(<SheetSlot onGone={late}>{null}</SheetSlot>);
    expect(screen.getByText('leaving')).toBeTruthy();
    expect(late).not.toHaveBeenCalled();
    act(() => leave());
    act(() => leave());
    expect(screen.queryByText('leaving')).toBeNull();
    expect(late).toHaveBeenCalledTimes(1);
    expect(early).not.toHaveBeenCalled();
  });
});
