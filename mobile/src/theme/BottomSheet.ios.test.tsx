// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => {
  const insets = { top: 59, bottom: 34, left: 0, right: 0 };
  return { useSafeAreaInsets: () => insets, initialWindowMetrics: { insets } };
});
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
const settle = vi.hoisted(() => vi.fn(async () => {}));
const phone = vi.hoisted(() => ({ moving: false }));
vi.mock('../../modules/hevalo-front', () => ({ front: { settleAsync: settle, movingAsync: async () => phone.moving } }));
// The system's stack: what each part was last given, so a test can speak for the system.
const system = vi.hoisted(() => ({ stack: {} as Record<string, (e?: unknown) => void>, sheet: {} as Record<string, unknown>, stacks: 0 }));
vi.mock('react-native-screens', async () => {
  const { createElement, useEffect } = await import('react');
  return {
    ScreenStack: (props: Record<string, never>) => {
      system.stack = props;
      useEffect(() => {
        system.stacks += 1;
      }, []);
      return createElement('div', { 'data-testid': 'stack' }, props.children);
    },
    ScreenStackItem: (props: Record<string, never>) => {
      if (props.screenId === 'sheet') system.sheet = props;
      return createElement('div', { 'data-testid': `item-${String(props.screenId)}` }, props.children);
    },
  };
});
import { Text } from 'react-native';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { BottomSheet, SheetScrollView } from './BottomSheet.ios';
import { SheetSlot } from './SheetSlot';
import { closeSheets, isLeaving, sheetIsUp, whenClear } from './sheetLeaving';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  system.stacks = 0;
  settle.mockClear();
  phone.moving = false;
});

Object.defineProperty(window, 'visualViewport', { value: { height: 852, width: 393, scale: 1 }, configurable: true });
window.dispatchEvent(new Event('resize'));

const tell = (what: string, event?: unknown): void => act(() => (system.sheet[what] as (e?: unknown) => void)(event));
const finish = (): void => act(() => system.stack.onFinishTransitioning!());
const rises = async (): Promise<void> => {
  await screen.findByTestId('item-sheet');
  tell('onWillAppear');
  tell('onAppear');
  finish();
};

describe('the sheet on an iPhone', () => {
  it('is the system’s own, as tall as what it holds, with its grabber', async () => {
    renderWithProviders(
      <BottomSheet visible onClose={vi.fn()} title="Rojda">
        <Text>Silav</Text>
      </BottomSheet>,
    );
    expect(await screen.findByRole('heading', { name: 'Rojda' })).toBeTruthy();
    expect(screen.getByText('Silav')).toBeTruthy();
    expect(system.sheet).toMatchObject({ stackPresentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true });
  });

  it('has the phone put the screen reader’s reach right once it is up, and again when it has gone', async () => {
    const sheet = (visible: boolean): React.JSX.Element => (
      <BottomSheet visible={visible} onClose={vi.fn()} title="Rojda">
        <Text>Silav</Text>
      </BottomSheet>
    );
    const { rerender, unmount } = renderWithProviders(sheet(true));
    await screen.findByTestId('item-sheet');
    tell('onWillAppear');
    expect(settle).not.toHaveBeenCalled();
    tell('onAppear');
    expect(settle).toHaveBeenCalledTimes(1);
    finish();
    expect(settle).toHaveBeenCalledTimes(1);
    rerender(sheet(false));
    finish();
    expect(settle).toHaveBeenCalledTimes(2);
    unmount();
    await waitFor(() => expect(settle).toHaveBeenCalledTimes(3), { timeout: 2000 });
  });

  it('keeps a list under its title: the body’s first child is bare room, where the system finds no scroll view to stretch', async () => {
    renderWithProviders(
      <BottomSheet visible onClose={vi.fn()} title="Rojda" testID="people">
        <SheetScrollView>
          <Text>Silav</Text>
        </SheetScrollView>
      </BottomSheet>,
    );
    const [room, header] = [...(await screen.findByTestId('people')).children];
    expect(room!.childElementCount).toBe(0);
    expect(header!.contains(screen.getByRole('heading', { name: 'Rojda' }))).toBe(true);
  });

  it('shows nothing while it is closed', async () => {
    renderWithProviders(
      <BottomSheet visible={false} onClose={vi.fn()}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await act(() => new Promise((r) => setTimeout(r, 40)));
    expect(screen.queryByTestId('stack')).toBeNull();
  });

  it('rests at the heights it is given, as parts of the tallest sheet', async () => {
    renderWithProviders(
      <BottomSheet visible onClose={vi.fn()} detents={['medium', 0.8, 'large']}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    expect(system.sheet.sheetAllowedDetents).toEqual([0.5, 0.8, 1]);
  });

  it('slides away on its ✕, and says it is closed once it has gone', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await rises();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('item-sheet')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    finish();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('stack')).toBeNull();
  });

  it('waits to be up before it leaves, so it never goes without its slide', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    tell('onWillAppear');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByTestId('item-sheet')).toBeTruthy();
    tell('onAppear');
    finish();
    expect(screen.queryByTestId('item-sheet')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    finish();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('says it is closed when the system’s swipe took it away', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await rises();
    tell('onDismissed');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('stack')).toBeNull();
  });

  it('keeps what it held while its caller takes it away, and does not answer the caller', async () => {
    const onClose = vi.fn();
    const sheet = (name: string | null) => (
      <BottomSheet visible={name !== null} onClose={onClose} title={name ?? undefined}>
        <Text>{name ?? 'nobody'}</Text>
      </BottomSheet>
    );
    const { rerender } = renderWithProviders(sheet('Baran'));
    await screen.findByTestId('item-sheet');
    tell('onWillAppear');
    rerender(sheet(null));
    expect(screen.getAllByText('Baran')).toHaveLength(2);
    expect(screen.queryByText('nobody')).toBeNull();
    tell('onAppear');
    finish();
    finish();
    expect(screen.queryByTestId('stack')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('may not be closed by hand while something it started is on its way', async () => {
    renderWithProviders(
      <BottomSheet visible onClose={vi.fn()} dismissible={false}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await rises();
    expect(system.sheet.gestureEnabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByTestId('item-sheet')).toBeTruthy();
  });

  it('opens the next sheet once the one before it has gone', async () => {
    const two = (first: boolean) => (
      <>
        <BottomSheet visible={!first} onClose={vi.fn()}>
          <Text>Duyem</Text>
        </BottomSheet>
        <BottomSheet visible={first} onClose={vi.fn()}>
          <Text>Yekem</Text>
        </BottomSheet>
      </>
    );
    const { rerender } = renderWithProviders(two(true));
    await rises();
    const firstStack = system.stack;
    rerender(two(false));
    await act(() => new Promise((r) => setTimeout(r, 40)));
    expect(screen.queryByText('Duyem')).toBeNull();
    act(() => (firstStack === system.stack ? firstStack : system.stack).onFinishTransitioning!());
    expect(await screen.findByText('Duyem')).toBeTruthy();
  });

  it('asks again when the system dropped it, and a sheet that never says it has gone holds nothing up', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    expect(system.stacks).toBe(1);
    await waitFor(() => expect(system.stacks).toBe(2), { timeout: 3000 });
    // The stack that dropped it stays, emptied, or the phone would hand it to the next that asks.
    expect(screen.getAllByTestId('stack')).toHaveLength(2);
    expect(screen.getAllByTestId('item-sheet')).toHaveLength(1);
    tell('onWillAppear');
    tell('onAppear');
    finish();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), { timeout: 2500 });
    expect(screen.queryByTestId('stack')).toBeNull();
  });

  it('does not ask again while the phone is too busy to draw, which would take down the one on its way', async () => {
    renderWithProviders(
      <BottomSheet visible onClose={vi.fn()}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    // Five frames a second.
    const draws = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((draw) => Number(setTimeout(() => draw(0), 200)));
    await act(() => new Promise((r) => setTimeout(r, 1300)));
    draws.mockRestore();
    expect(system.stacks).toBe(1);
  });

  it('does not ask again while the phone is still raising it, however calm the app’s own frames are', async () => {
    phone.moving = true;
    renderWithProviders(
      <BottomSheet visible onClose={vi.fn()}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    await act(() => new Promise((r) => setTimeout(r, 2600)));
    expect(system.stacks).toBe(1);
    expect(screen.getByTestId('item-sheet')).toBeTruthy();
    // It was dropped after all: the phone has come to rest and never told of it.
    phone.moving = false;
    await waitFor(() => expect(system.stacks).toBe(2), { timeout: 3000 });
  });

  it('gives a phone that draws in fits and starts more time, though not for ever', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal('requestAnimationFrame', (draw: FrameRequestCallback) => setTimeout(() => draw(0), 60));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    renderWithProviders(
      <BottomSheet visible onClose={vi.fn()}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    await act(async () => void vi.advanceTimersByTime(4500));
    expect(screen.queryByTestId('item-sheet')).toBeTruthy();
    expect(system.stacks).toBe(1);
    await act(async () => void vi.advanceTimersByTime(2000));
    await act(async () => void vi.advanceTimersByTime(700));
    await act(async () => void vi.advanceTimersByTime(100));
    expect(system.stacks).toBe(2);
    cleanup();
    vi.advanceTimersByTime(700);
    expect(isLeaving()).toBe(false);
  });

  it('counts as closed when the system never shows it, so the button that asked for it works again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    // Each wait is the second it is given, and then the time the last one may need to go.
    await act(async () => void vi.advanceTimersByTime(1100));
    await act(async () => void vi.advanceTimersByTime(700));
    await act(async () => void vi.advanceTimersByTime(1100));
    await act(async () => void vi.advanceTimersByTime(700));
    expect(screen.getAllByTestId('stack')).toHaveLength(3);
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => void vi.advanceTimersByTime(1100));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('stack')).toBeNull();
    await act(async () => void vi.advanceTimersByTime(700));
    expect(isLeaving()).toBe(false);
  });

  it('stays away when it was swiped off before a busy phone could redraw', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    act(() => {
      (system.sheet.onWillAppear as () => void)();
      (system.sheet.onAppear as () => void)();
      (system.sheet.onDismissed as () => void)();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('stack')).toBeNull();
  });

  it('is not taken along by a finger still moving down as it rises', async () => {
    renderWithProviders(
      <BottomSheet visible onClose={vi.fn()}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    tell('onWillAppear');
    expect(system.sheet.gestureEnabled).toBe(false);
    tell('onAppear');
    expect(system.sheet.gestureEnabled).toBe(true);
  });

  it('stays however long the finger that pulled the page is down, and still closes at a tap', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} pulledUp>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await rises();
    expect(system.sheet.gestureEnabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    tell('onDismissed');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('comes back when the finger that pulled the page lets go and the system closes it', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose} pulledUp>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await rises();
    tell('onDismissed');
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(system.stacks).toBe(2), { timeout: 2000 });
    await rises();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    tell('onDismissed');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('comes back when it is taken down before it was up, and only then may be swiped away', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    tell('onWillAppear');
    tell('onDismissed');
    expect(onClose).not.toHaveBeenCalled();
    // What took it down may still be on its way out, and would take the next one down as well.
    expect(system.stacks).toBe(1);
    expect(screen.queryByTestId('item-sheet')).toBeNull();
    await waitFor(() => expect(system.stacks).toBe(2), { timeout: 2000 });
    await rises();
    tell('onDismissed');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('holds nothing up when its ✕ is tapped twice before a redraw', async () => {
    const open = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={vi.fn()}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await rises();
    const close = screen.getByRole('button', { name: 'Close' });
    act(() => {
      close.click();
      close.click();
    });
    finish();
    whenClear(open);
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
  });

  it('hears that it is up when the system says it is shown and finished in one breath, and then slides away as ever', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <BottomSheet visible onClose={onClose}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    act(() => {
      (system.sheet.onWillAppear as () => void)();
      (system.sheet.onAppear as () => void)();
      system.stack.onFinishTransitioning!();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('item-sheet')).toBeNull();
    finish();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('slides away even when it never said it was up, and a page asked for meanwhile waits for its end', async () => {
    const [onClose, open] = [vi.fn(), vi.fn()];
    renderWithProviders(
      <BottomSheet visible onClose={onClose}>
        <Text>Silav</Text>
      </BottomSheet>,
    );
    await screen.findByTestId('item-sheet');
    tell('onWillAppear');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    whenClear(open);
    await waitFor(() => expect(screen.queryByTestId('item-sheet')).toBeNull(), { timeout: 2000 });
    expect(screen.getByTestId('stack')).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    finish();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('makes way for a page that opens under it, unless something it started is on its way', async () => {
    const sheet = (busy: boolean) => (
      <BottomSheet visible onClose={vi.fn()} dismissible={!busy}>
        <Text>Silav</Text>
      </BottomSheet>
    );
    const { rerender } = renderWithProviders(sheet(true));
    await rises();
    act(closeSheets);
    expect(screen.getByTestId('item-sheet')).toBeTruthy();
    rerender(sheet(false));
    act(closeSheets);
    expect(screen.queryByTestId('item-sheet')).toBeNull();
  });

  it('slides away with what it held when its page drops it, and only then is gone', async () => {
    const page = (open: boolean) => (
      <SheetSlot>
        {open ? (
          <BottomSheet visible onClose={vi.fn()}>
            <Text>Silav</Text>
          </BottomSheet>
        ) : null}
      </SheetSlot>
    );
    const { rerender } = renderWithProviders(page(true));
    await rises();
    expect(sheetIsUp()).toBe(true);
    rerender(page(false));
    expect(screen.getByTestId('stack')).toBeTruthy();
    expect(screen.queryByTestId('item-sheet')).toBeNull();
    finish();
    expect(screen.queryByTestId('stack')).toBeNull();
    expect(sheetIsUp()).toBe(false);
  });
});
