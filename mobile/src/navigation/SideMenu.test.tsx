// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { SideMenu, type MenuGroup } from './SideMenu';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

// A phone's screen: jsdom's window has no size, and the panel is a share of its width.
Object.defineProperty(window, 'visualViewport', { value: { height: 800, width: 400, scale: 1 }, configurable: true });
window.dispatchEvent(new Event('resize'));

const groups: MenuGroup[] = [{ titleKey: null, links: [{ key: 'friends', labelKey: 'nav.friends', icon: 'people', onPress: () => undefined }] }];

/**
 * A finger on `from`, sideways `dx` points in steps of 20, `msPerStep` apart (without, let go of slowly), and off. With
 * `lifted` it had gone that far by the time it lifted, as a phone too slow to tell of every step says.
 */
function swipe(from: Element, dx: number, msPerStep?: number, lifted = dx): void {
  let time = 1_000_000;
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => time);
  const at = (x: number) => ({ clientX: x, clientY: 300, pageX: x, pageY: 300, buttons: 1 });
  fireEvent.mouseDown(from, { ...at(200), button: 0 });
  for (let x = 200; Math.abs(x - 200) < Math.abs(dx); x += Math.sign(dx) * 20) {
    fireEvent.mouseMove(from, at(x));
    time += msPerStep ?? 1;
  }
  fireEvent.mouseMove(from, at(200 + dx));
  // Let go slowly: held still a moment first, so it lifts with no speed.
  if (msPerStep === undefined) time += 200;
  fireEvent.mouseUp(from, at(200 + lifted));
  clock.mockRestore();
}

describe('the side menu under a finger', () => {
  it('closes when pushed most of the way back to the edge it came from', () => {
    const onClose = vi.fn();
    renderWithProviders(<SideMenu open onClose={onClose} groups={groups} side="end" />);
    // From the end edge: the right, in English.
    swipe(screen.getByText('Friends'), 260);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a quick flick towards its edge from barely moved', () => {
    const onClose = vi.fn();
    renderWithProviders(<SideMenu open onClose={onClose} groups={groups} side="end" />);
    swipe(screen.getByText('Friends'), 60, 10);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('goes by where the finger lifted, not by the last step a slow phone told of', () => {
    const onClose = vi.fn();
    renderWithProviders(<SideMenu open onClose={onClose} groups={groups} side="end" />);
    swipe(screen.getByText('Friends'), 100, undefined, 240);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open when let go a little way along', () => {
    const onClose = vi.fn();
    renderWithProviders(<SideMenu open onClose={onClose} groups={groups} side="end" />);
    swipe(screen.getByText('Friends'), 60);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stays open when pulled the other way, further open than it goes', () => {
    const onClose = vi.fn();
    renderWithProviders(<SideMenu open onClose={onClose} groups={groups} side="end" />);
    swipe(screen.getByText('Friends'), -200);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes from its own close button', () => {
    const onClose = vi.fn();
    renderWithProviders(<SideMenu open onClose={onClose} groups={groups} side="end" />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes from a tap on the page beside it', () => {
    const onClose = vi.fn();
    renderWithProviders(<SideMenu open onClose={onClose} groups={groups} side="end" />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('the side menu’s contents', () => {
  it('is headed by whose menu it is', () => {
    renderWithProviders(<SideMenu open onClose={() => undefined} groups={groups} side="end" />);
    expect(screen.getByText('rojda')).toBeTruthy();
  });

  it('closes and then opens the place a row names, with what waits there counted', () => {
    const onClose = vi.fn();
    const onPress = vi.fn();
    const shop: MenuGroup[] = [{ titleKey: 'nav.menu.yours', links: [{ key: 'shop', labelKey: 'profile.shop', icon: 'cart', badge: 3, onPress }] }];
    renderWithProviders(<SideMenu open onClose={onClose} groups={shop} side="end" />);
    expect(screen.getByText('Yours')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Shop, 3' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
