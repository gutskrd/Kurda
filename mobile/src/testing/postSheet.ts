import { fireEvent, screen, within } from '@testing-library/react';
import { fadeOut } from './sheets';

const row = () => within(screen.getByTestId('post-ways'));

/** The round buttons of the open post sheet, by name and in order. */
export const rowOpen = (): (string | null)[] =>
  row()
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label'));

/** The same without the link's two, which end every post's row. */
export const waysOpen = (): (string | null)[] => rowOpen().filter((name) => name !== 'Copy link' && name !== 'Other apps');

/** Presses one of them. What it does begins once the sheet has gone. */
export function chooseWay(label: string): void {
  fireEvent.click(row().getByRole('button', { name: label }));
  if (screen.queryByTestId('post-sheet')) fadeOut('post-sheet');
}
