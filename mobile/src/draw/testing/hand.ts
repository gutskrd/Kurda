/** Drawing in component tests: the page opened from a sheet's tools, a finger over it, and Done. */
import { fireEvent, screen } from '@testing-library/react';
import { PAPER_H, PAPER_W } from '@kurda/shared';
import { laidOut } from '../../testing/layout';

/** Points to a page unit on the page as it is laid out here. */
export const SCALE = 0.4;

const wait = (ms: number): Promise<void> => new Promise((go) => setTimeout(go, ms));

/** Opens the page a sheet is drawn on; `sheet` is the test id of the sheet's desk. */
export function openDrawing(sheet: string): void {
  fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
  laidOut(screen.getByTestId(`${sheet}-draw-stage`), { width: PAPER_W * SCALE, height: PAPER_H * SCALE });
}

/** One finger along a path, in page units, on the page with these test ids. */
export async function drawLine(sheet: string, path: readonly (readonly [number, number])[], page = `${sheet}-draw`): Promise<void> {
  const canvas = screen.getByTestId(`${page}-canvas`);
  // The touch reaches over the stage at its sides.
  const at = ([x, y]: readonly [number, number]) => ({ clientX: x * SCALE + 8, clientY: y * SCALE });
  fireEvent.mouseDown(canvas, at(path[0]!));
  for (const place of path.slice(1)) {
    await wait(3);
    fireEvent.mouseMove(canvas, at(place));
  }
  fireEvent.mouseUp(canvas, at(path.at(-1)!));
  // As a browser does after every press; the gesture takes it.
  fireEvent.click(canvas);
}

export const doneDrawing = (sheet: string): void => void fireEvent.click(screen.getByTestId(`${sheet}-draw-done`));

/** Opens the page, draws one line and goes back to the sheet. */
export async function drawOn(sheet: string, path: readonly (readonly [number, number])[] = [[100, 150], [225, 200], [350, 300]]): Promise<void> {
  openDrawing(sheet);
  await drawLine(sheet, path);
  doneDrawing(sheet);
}
