// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { phoneSetting, usePhoneSetting } from './phoneSetting';

afterEach(cleanup);

it('is asked and listened to once for a whole page, tells all of it, and is let go with the last that goes by it', () => {
  let phone = false;
  let hear: (on: boolean) => void = () => undefined;
  const ask = vi.fn((tell: (on: boolean) => void) => tell(phone));
  const remove = vi.fn();
  const listen = vi.fn((tell: (on: boolean) => void) => {
    hear = tell;
    return { remove };
  });
  const setting = phoneSetting(false, ask, listen);
  const Button = (): React.JSX.Element => <button>{usePhoneSetting(setting) ? 'still' : 'moving'}</button>;
  const page = (buttons: number): React.JSX.Element => <>{Array.from({ length: buttons }, (_, i) => <Button key={i} />)}</>;

  const { rerender, unmount } = render(page(40));
  expect([ask, listen].map((called) => called.mock.calls.length)).toEqual([1, 1]);
  act(() => hear(true));
  expect(screen.getAllByText('still')).toHaveLength(40);
  rerender(page(3));
  expect(remove).not.toHaveBeenCalled();
  unmount();
  expect(remove).toHaveBeenCalledOnce();

  // Changed while nothing went by it: the next page asks again.
  phone = false;
  render(page(2));
  expect(ask).toHaveBeenCalledTimes(2);
  expect(screen.getAllByText('moving')).toHaveLength(2);
});
