// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { NavigationContext } from '@react-navigation/core';
const shown = vi.hoisted(() => ({ visible: undefined as boolean | undefined, dismissed: (): void => undefined }));
vi.mock('react-native', () => ({
  Modal: ({ visible, onDismiss, children }: { visible: boolean; onDismiss: () => void; children: React.ReactNode }) => {
    shown.visible = visible;
    shown.dismissed = onDismiss;
    return visible ? <div data-testid="page">{children}</div> : null;
  },
}));
import { Modal } from './Modal.ios';
import { InSheet } from './SheetSlot';
import { isLeaving, sheetOnScreen, startLeaving, whenClear } from './sheetLeaving';

afterEach(() => {
  cleanup();
  // The system says the last page has gone, so the next test starts with none on its way out.
  shown.dismissed();
});
const frame = (): Promise<void> => act(async () => void (await new Promise((r) => requestAnimationFrame(r))));

describe('a page over the whole screen on an iPhone', () => {
  it('is shown a frame after it is asked for, and goes at once', async () => {
    const { rerender } = render(<Modal visible>Silav</Modal>);
    expect(shown.visible).toBe(false);
    await frame();
    expect(screen.getByTestId('page').textContent).toBe('Silav');
    rerender(<Modal visible={false}>Silav</Modal>);
    expect(shown.visible).toBe(false);
  });

  it('waits for a sheet to go first', async () => {
    const off = sheetOnScreen();
    render(<Modal>Silav</Modal>);
    await frame();
    await frame();
    expect(shown.visible).toBe(false);
    act(off);
    expect(shown.visible).toBe(true);
  });

  it('holds back what opens after it until the system says it has gone', async () => {
    const [next, told] = [vi.fn(), vi.fn()];
    const { rerender } = render(<Modal visible onDismiss={told}>Silav</Modal>);
    await frame();
    rerender(<Modal visible={false} onDismiss={told}>Silav</Modal>);
    whenClear(next);
    await frame();
    await frame();
    expect(next).not.toHaveBeenCalled();
    act(() => shown.dismissed());
    expect(next).toHaveBeenCalledTimes(1);
    expect(told).toHaveBeenCalledTimes(1);
  });

  it('holds it back for a while when it was taken away whole, and not at all when it was never shown', async () => {
    render(<Modal visible={false}>Silav</Modal>).unmount();
    expect(isLeaving()).toBe(false);
    const { unmount } = render(<Modal>Silav</Modal>);
    await frame();
    unmount();
    expect(isLeaving()).toBe(true);
    await waitFor(() => expect(isLeaving()).toBe(false), { timeout: 2000 });
  });

  it('closes when another page comes in front of its own', async () => {
    const left = new Set<() => void>();
    const page = {
      addListener: (_: string, listener: () => void) => {
        left.add(listener);
        return () => void left.delete(listener);
      },
    };
    const close = vi.fn();
    const at = (visible: boolean) => (
      <NavigationContext.Provider value={page as never}>
        <Modal visible={visible} onRequestClose={close}>
          Silav
        </Modal>
      </NavigationContext.Provider>
    );
    const { rerender } = render(at(false));
    left.forEach((say) => say());
    expect(close).not.toHaveBeenCalled();
    rerender(at(true));
    left.forEach((say) => say());
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('opens over the sheet it stands in, but not while one is leaving', async () => {
    const off = sheetOnScreen();
    const gone = startLeaving();
    render(
      <InSheet>
        <Modal>Silav</Modal>
      </InSheet>,
    );
    await frame();
    expect(shown.visible).toBe(false);
    act(gone);
    expect(shown.visible).toBe(true);
    act(off);
  });
});
