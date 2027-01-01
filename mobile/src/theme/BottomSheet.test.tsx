// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('./Pressable', () => import('../testing/reach'));
import { Text } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { onHaptic, setHapticDriver } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { forgetReach, reachLimitOf, reachOf } from '../testing/reach';
import { BottomSheet, SheetScrollView } from './BottomSheet';
import { ReachGroup } from './Pressable';
import { SheetSlot } from './SheetSlot';
import { detentHeights } from './sheetMotion';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  forgetReach();
});

// A phone's screen: jsdom's window has no height, and a sheet's heights are fractions of it.
Object.defineProperty(window, 'visualViewport', { value: { height: 800, width: 390, scale: 1 }, configurable: true });
window.dispatchEvent(new Event('resize'));

describe('the bottom sheet', () => {
  it('shows its title and what is in it, named for a screen reader as a header', () => {
    renderWithProviders(
      <BottomSheet visible onClose={() => undefined} title="New club">
        <Text>Name</Text>
      </BottomSheet>,
    );
    expect(screen.getByRole('heading', { name: 'New club' })).toBeTruthy();
    expect(screen.getByText('Name')).toBeTruthy();
  });

  it('has no border of its own, which would let the page show through along the screen’s edge on Android', () => {
    renderWithProviders(
      <BottomSheet visible onClose={() => undefined} title="New club" testID="club">
        <Text>Name</Text>
      </BottomSheet>,
    );
    const { borderTopWidth, borderBottomWidth, borderLeftWidth, borderRightWidth } = getComputedStyle(screen.getByTestId('club'));
    expect([borderTopWidth, borderBottomWidth, borderLeftWidth, borderRightWidth].filter((width) => Number.parseFloat(width) > 0)).toEqual([]);
  });

  it('closes from its ✕, the one "Close" a screen reader is told of beside the dimmed page', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} title="New club">
        <Text>Name</Text>
      </BottomSheet>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps its ✕ when the content carries its own heading', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose}>
        <Text>Îstîkan</Text>
      </BottomSheet>,
    );
    expect(screen.queryByRole('heading')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('steps back from its ‹ in a sheet with steps, without closing', () => {
    const onBack = vi.fn();
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} onBack={onBack} title="A gift">
        <Text>What</Text>
      </BottomSheet>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stays open while something it started is on its way', () => {
    const onClose = vi.fn();
    const { rerender } = renderWithProviders(
      <BottomSheet visible onClose={onClose} dismissible={false}>
        <Text>Deleting</Text>
      </BottomSheet>,
    );
    const scrim = screen.getByTestId('sheet-scrim');
    const x = screen.getByRole('button', { name: 'Close' });
    expect(x.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(scrim);
    fireEvent.click(x);
    expect(onClose).not.toHaveBeenCalled();

    // Answered: it closes again like any sheet.
    rerender(
      <BottomSheet visible onClose={onClose} dismissible>
        <Text>Deleting</Text>
      </BottomSheet>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('reads a title in a language of its own in that language', () => {
    renderWithProviders(
      <BottomSheet visible onClose={() => undefined} title="Nanê germ" titleLanguage={{ accessibilityLanguage: 'ku' }}>
        <Text>Story</Text>
      </BottomSheet>,
    );
    expect(screen.getByRole('heading', { name: 'Nanê germ' }).getAttribute('lang')).toBe('ku');
  });

  it('shows nothing while it is closed', () => {
    renderWithProviders(
      <BottomSheet visible={false} onClose={() => undefined} title="New club">
        <Text>Name</Text>
      </BottomSheet>,
    );
    expect(screen.queryByText('Name')).toBeNull();
  });

  it('keeps open through a tap on the page behind while it still rises, as that is the press that opened it', async () => {
    const onClose = vi.fn();
    patchReactNativeWeb({ reduceMotion: false });
    try {
      renderWithProviders(
        <BottomSheet visible onClose={onClose} title="The stall">
          <Text>Seeds</Text>
        </BottomSheet>,
      );
      // The device's motion setting is read once the sheet is drawn; the tap comes while it is on its way up.
      await act(() => new Promise((done) => setTimeout(done, 20)));
      const scrim = screen.getByTestId('sheet-scrim');
      fireEvent.click(scrim);
      await act(() => new Promise((done) => setTimeout(done, 40)));
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByText('Seeds')).toBeTruthy();
      // Once it has come to rest, the same tap closes it.
      await act(() => new Promise((done) => setTimeout(done, 700)));
      fireEvent.click(scrim);
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    } finally {
      cleanup();
      patchReactNativeWeb({ reduceMotion: true });
    }
  });

  it('slides out before it goes when its caller closes it, as it does from its ✕, and goes where it stands under Reduce Motion', async () => {
    const sheet = (visible: boolean) => (
      <BottomSheet visible={visible} onClose={() => undefined} title="New club" testID="sheet">
        <Text>Name</Text>
      </BottomSheet>
    );
    // Below the screen's 800 points, with nothing of it left showing.
    const away = (): boolean => screen.getByTestId('sheet').style.transform.includes('translateY(800px)');
    patchReactNativeWeb({ reduceMotion: false });
    try {
      const moving = renderWithProviders(sheet(true));
      await act(() => new Promise((done) => setTimeout(done, 400)));
      expect(away()).toBe(false);
      moving.rerender(sheet(false));
      await waitFor(() => expect(away()).toBe(true));
      cleanup();
    } finally {
      patchReactNativeWeb({ reduceMotion: true });
    }
    const still = renderWithProviders(sheet(true));
    await act(() => new Promise((done) => setTimeout(done, 50)));
    still.rerender(sheet(false));
    await act(() => new Promise((done) => setTimeout(done, 400)));
    expect(away()).toBe(false);
  });
});

/** A finger down on `from`, moved `dy` points in steps of 20 (or of `step`), and up: `msPerStep` apart for a flick, else released slowly. */
function drag(from: Element, dy: number, msPerStep?: number, step = 20): void {
  let time = 1_000_000;
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => time);
  const at = (y: number) => ({ clientX: 100, clientY: y, pageX: 100, pageY: y, buttons: 1 });
  fireEvent.mouseDown(from, { ...at(300), button: 0 });
  for (let y = 300; Math.abs(y - 300) < Math.abs(dy); y += Math.sign(dy) * step) {
    if (y !== 300) fireEvent.mouseMove(from, at(y));
    time += msPerStep ?? 1;
  }
  fireEvent.mouseMove(from, at(300 + dy));
  // Released slowly: held still first, so it lifts with no speed.
  if (msPerStep === undefined) time += 200;
  fireEvent.mouseUp(from, at(300 + dy));
  clock.mockRestore();
}

describe('the bottom sheet under a finger', () => {
  it('closes when dragged down past half from anywhere on it, not only its grabber', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} title="New club">
        <Text>Name</Text>
      </BottomSheet>,
    );
    drag(screen.getByText('Name'), 500);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a quick flick down from near the top, where a slow drag as far would not', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} title="New club">
        <Text>Name</Text>
      </BottomSheet>,
    );
    // 80 points in 40 ms is 2000 points a second, which would carry it about 1000 points.
    drag(screen.getByText('Name'), 80, 10);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a pull a busy phone tells all at once, and lets go of a moment later', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} title="New club">
        <Text>Name</Text>
      </BottomSheet>,
    );
    drag(screen.getByText('Name'), 500, undefined, 500);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays when let go a little way down', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} title="New club">
        <Text>Name</Text>
      </BottomSheet>,
    );
    drag(screen.getByText('Name'), 80);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stays however far it is dragged while it may not close', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} dismissible={false}>
        <Text>Deleting</Text>
      </BottomSheet>,
    );
    drag(screen.getByText('Deleting'), 700);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves a drag in scrolled content to the content, and takes it again once the content is back at its top', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} title="Letters">
        <SheetScrollView testID="letters">
          <Text>A</Text>
        </SheetScrollView>
      </BottomSheet>,
    );
    const list = screen.getByTestId('letters');
    list.scrollTop = 240;
    fireEvent.scroll(list);
    drag(screen.getByText('A'), 500);
    expect(onClose).not.toHaveBeenCalled();

    // A scroll view reports at most every 16 ms.
    await new Promise((resolve) => setTimeout(resolve, 20));
    list.scrollTop = 0;
    fireEvent.scroll(list);
    drag(screen.getByText('A'), 500);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('with medium and large, opens at medium and moves between them from its grabber, felt as it lands', () => {
    const felt: string[] = [];
    const restore = setHapticDriver(() => undefined);
    const stop = onHaptic((e) => felt.push(e));
    renderWithProviders(
      <BottomSheet visible onClose={() => undefined} title="Filters" detents={['medium', 'large']} testID="filters">
        <Text>Sort</Text>
      </BottomSheet>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    expect(screen.getByRole('button', { name: 'Collapse' })).toBeTruthy();
    expect(felt).toEqual(['tap']);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse' }));
    expect(screen.getByRole('button', { name: 'Expand' })).toBeTruthy();
    stop();
    restore();
  });

  it('is not made while it is closed and has never been open, and then kept', () => {
    const drags = vi.spyOn(Gesture, 'Pan');
    const sheet = (visible: boolean) => (
      <BottomSheet visible={visible} onClose={() => undefined} title="New club">
        <Text>Name</Text>
      </BottomSheet>
    );
    const { rerender } = renderWithProviders(sheet(false));
    expect(drags).not.toHaveBeenCalled();
    rerender(sheet(true));
    expect(screen.getByText('Name')).toBeTruthy();
    rerender(sheet(false));
    rerender(sheet(true));
    expect(screen.getByText('Name')).toBeTruthy();
    expect(drags).toHaveBeenCalledTimes(1);
    drags.mockRestore();
  });

  it('gives its place up when its page drops it before it ever opened', () => {
    const gone = vi.fn();
    const slot = (sheet: boolean) => (
      <SheetSlot onGone={gone}>{sheet ? <BottomSheet visible={false} onClose={() => undefined}>{null}</BottomSheet> : null}</SheetSlot>
    );
    const { rerender } = renderWithProviders(slot(true));
    expect(gone).not.toHaveBeenCalled();
    rerender(slot(false));
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it('has no grabber control when it has one height', () => {
    renderWithProviders(
      <BottomSheet visible onClose={() => undefined} title="New club">
        <Text>Name</Text>
      </BottomSheet>,
    );
    expect(screen.queryByRole('button', { name: 'Expand' })).toBeNull();
  });
});

describe('how far the bottom sheet’s controls answer a finger', () => {
  it('lets its ✕ and ‹ reach 9 past their 30pt circles, a fingertip’s 48', () => {
    renderWithProviders(
      <BottomSheet visible onClose={() => undefined} onBack={() => undefined} title="A gift">
        <Text>What</Text>
      </BottomSheet>,
    );
    const nine = { top: 9, bottom: 9, left: 9, right: 9 };
    expect(reachOf('Back')).toEqual(nine);
    // The dimmed page is also named Close and drawn first, so the name ends on the ✕.
    expect(reachOf('Close')).toEqual(nine);
  });

  it('lets its grabber reach down into the header only, since the sheet’s own edge cuts off anything above it', () => {
    renderWithProviders(
      <BottomSheet visible onClose={() => undefined} title="Filters" detents={['medium', 'large']} testID="filters">
        <Text>Sort</Text>
      </BottomSheet>,
    );
    expect(reachOf('filters-grabber')).toEqual({ top: 0, bottom: 8, left: 0, right: 0 });
  });

  it('starts afresh from the group of the screen it was opened from', () => {
    renderWithProviders(
      <ReachGroup gap={0} rowGap={0}>
        <BottomSheet visible onClose={() => undefined} onBack={() => undefined} title="A gift">
          <Text>What</Text>
        </BottomSheet>
      </ReachGroup>,
    );
    expect(reachLimitOf('Back')).toBeNull();
    expect(reachOf('Back')).toEqual({ top: 9, bottom: 9, left: 9, right: 9 });
  });
});

/**
 * Lays the sheet out as a phone would: react-native-web reports layout only through a ResizeObserver, which the test
 * page lacks, so its layout handler is called directly.
 */
function layOut(sheet: HTMLElement, layout: { x: number; y: number; width: number; height: number }): void {
  const handler = (sheet as unknown as { __reactLayoutHandler?: (e: unknown) => void }).__reactLayoutHandler;
  if (!handler) throw new Error('the sheet reports no layout');
  act(() => handler({ nativeEvent: { layout } }));
}

describe('a tap on the page just above the bottom sheet', () => {
  it('does nothing within 12 points of the sheet’s top edge, and closes the sheet from higher up', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} title="New club" testID="sheet">
        <Text>Name</Text>
      </BottomSheet>,
    );
    layOut(screen.getByTestId('sheet'), { x: 0, y: 500, width: 390, height: 300 });
    const scrim = screen.getByTestId('sheet-scrim');
    // A grabber tap that landed a little high.
    fireEvent.click(scrim, { clientX: 195, clientY: 492 });
    fireEvent.click(scrim, { clientX: 195, clientY: 489 });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(scrim, { clientX: 195, clientY: 480 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('measures from where the sheet rests, at a shorter height with the rest of it below the screen', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} title="Filters" detents={['medium', 'large']} testID="sheet">
        <Text>Sort</Text>
      </BottomSheet>,
    );
    const [medium, large] = detentHeights(['medium', 'large'], 800);
    // Laid out at full height but resting at medium, so what shows starts below the laid-out top.
    layOut(screen.getByTestId('sheet'), { x: 0, y: 800 - large!, width: 390, height: large! });
    const scrim = screen.getByTestId('sheet-scrim');
    fireEvent.click(scrim, { clientX: 195, clientY: 800 - medium! - 6 });
    expect(onClose).not.toHaveBeenCalled();
    // Above what shows, though below the laid-out top: the page, so a close.
    fireEvent.click(scrim, { clientX: 195, clientY: 800 - large! + 20 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('still closes a sheet narrower than the screen from beside it', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} title="New club" testID="sheet">
        <Text>Name</Text>
      </BottomSheet>,
    );
    layOut(screen.getByTestId('sheet'), { x: 200, y: 500, width: 600, height: 300 });
    fireEvent.click(screen.getByTestId('sheet-scrim'), { clientX: 120, clientY: 600 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes the sheet as before while it has not been laid out yet', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} title="New club">
        <Text>Name</Text>
      </BottomSheet>,
    );
    fireEvent.click(screen.getByTestId('sheet-scrim'), { clientX: 195, clientY: 795 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
