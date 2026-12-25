import { act, fireEvent, screen } from '@testing-library/react';

/** Opens the stickers behind `button` and taps `kind` in `tray`, as a finger would. */
export async function tapSticker(button: string, kind: string, tray = 'hevalo'): Promise<void> {
  fireEvent.click(await screen.findByTestId(button));
  const tab = await screen.findByTestId(`${button}-tray-tab-${tray}`);
  // The handlers of a sheet that has just opened are there a moment after it.
  await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  fireEvent.click(tab);
  fireEvent.click(await screen.findByTestId(`${button}-tray-${kind}`));
}
