// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { NavigationContext } from '@react-navigation/core';
const shown = vi.hoisted(() => ({ visible: undefined as boolean | undefined }));
vi.mock('react-native', () => ({
  Modal: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => {
    shown.visible = visible;
    return visible ? <div data-testid="page">{children}</div> : null;
  },
}));
import { Modal } from './Modal.ios';
import { InSheet } from './SheetSlot';
import { sheetOnScreen, startLeaving } from './sheetLeaving';

afterEach(cleanup);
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
