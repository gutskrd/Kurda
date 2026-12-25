import { act, screen, waitFor } from '@testing-library/react';

/** What react-native-web keeps on an element for its layout handler; the test page measures nothing itself. */
type Measured = Element & { __reactLayoutHandler?: (event: unknown) => void };

/** The list's own height, and the height every row is given. */
const PAGE = 700;
const ROW = 56;

const layOut = (el: Element, height: number, y = 0): void =>
  (el as Measured).__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y, width: 390, height } } });

/** Scrolls a list to its far end, as a thumb would, until `reached` is true: rows are drawn a few at a time on the way. */
export async function reachEnd(testID: string, reached: () => boolean): Promise<void> {
  const list = screen.getByTestId(testID);
  for (const side of ['clientHeight', 'offsetHeight']) Object.defineProperty(list, side, { configurable: true, value: PAGE });
  await waitFor(() => {
    const content = list.firstElementChild!;
    const tall = content.childElementCount * ROW;
    Object.defineProperty(list, 'scrollHeight', { configurable: true, value: tall });
    act(() => {
      layOut(list, PAGE);
      [...content.children].forEach((row, i) => layOut(row, ROW, i * ROW));
      layOut(content, tall);
      list.scrollTop = Math.max(0, tall - PAGE);
      list.dispatchEvent(new Event('scroll', { bubbles: true }));
    });
    if (!reached()) throw new Error('the list has not reached its end');
  });
}
