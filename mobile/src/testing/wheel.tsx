/** The round menu of something held down (theme/Wheel.tsx), for component tests: held open, read and chosen from. */
import type { ReactNode } from 'react';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { WheelHost } from '../theme/Wheel';

/** What a test draws, with the one host the app has at its root. */
export const withWheel = (ui: ReactNode): React.JSX.Element => (
  <>
    {ui}
    <WheelHost />
  </>
);

/** Longer than any finger must rest. */
const HELD_MS = 600;

/** A finger that rests on `target` and lifts without having moved. The click a browser sends after it is kept from the target. */
export async function holdDown(target: Element, [clientX, clientY]: readonly [number, number] = [195, 400]): Promise<void> {
  fireEvent.mouseDown(target, { button: 0, buttons: 1, clientX, clientY });
  await act(() => new Promise<void>((go) => setTimeout(go, HELD_MS)));
  fireEvent.mouseUp(target, { button: 0, clientX, clientY });
  fireEvent.click(target);
}

/** What the menu shows now, without the ring that is folding in as another springs out. */
const open = (): HTMLElement[] => within(screen.getByTestId('wheel')).queryAllByTestId(/^wheel-/).filter((one) => !one.closest('[aria-hidden="true"]'));
const keyOf = (petal: HTMLElement): string => petal.getAttribute('data-testid')!.slice('wheel-'.length);

/** The petals of the ring now open, by what they are for and in order; its middle is not one, nor is the light on it. */
export const petals = (): string[] => open().map(keyOf).filter((key) => !['middle', 'name', 'light', 'past'].includes(key));

/** Opens the round menu from the "⋯" beside a post on its page, which first asks where it stands. */
export async function openMore(): Promise<void> {
  fireEvent.click(screen.getByTestId('page-menu'));
  await screen.findByTestId('wheel');
}

/** Taps a petal of the ring now open, or its `middle`, the way back and out. */
export function choosePetal(key: string): void {
  const petal = open().find((one) => keyOf(one) === key);
  if (!petal) throw new Error(`no petal "${key}" among ${petals().join(', ')}`);
  fireEvent.click(petal);
}
