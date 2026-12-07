import { fireEvent, screen } from '@testing-library/react';

/** react-native-web takes a closed sheet away once its fade has played, which jsdom never plays: play it out. */
export function fadeOut(testID: string): void {
  let el: HTMLElement | null = screen.getByTestId(testID);
  while (el && el.parentElement?.parentElement !== document.body) el = el.parentElement;
  fireEvent.animationEnd(el!);
}
