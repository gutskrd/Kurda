// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('@react-navigation/elements', async () => ({ HeaderHeightContext: (await import('react')).createContext<number | undefined>(0) }));
vi.mock('../errors/crashReporting', () => ({ reportRenderError: vi.fn() }));
import { useState, type ReactNode } from 'react';
import { HeaderHeightContext } from '@react-navigation/elements';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { useI18n } from '../i18n/I18nContext';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { backFrom } from './pageBack';
import { pageLayout } from './pages';
import { HeaderButton } from './HeaderButton';
import { ScreenHeader } from './ScreenHeader.ios';

patchReactNativeWeb({ reduceMotion: true });

/** What the phone's bar has been given: the options as the stack would hold them, one call over the last. */
let bar: NativeStackNavigationOptions = {};
const setOptions = vi.fn((options: NativeStackNavigationOptions) => {
  bar = { ...bar, ...options };
});
const page = { isFocused: () => true, goBack: vi.fn(), setOptions };

beforeEach(() => {
  bar = {};
  setOptions.mockClear();
  page.goBack.mockClear();
});
afterEach(() => {
  cleanup();
  testAuth.user = { ...testAuth.user, kind: undefined };
});

/** A page as the stack draws it, with the phone's bar beside it; the bar's height is what the phone says. */
function Stack({ children, height = 0, presentation = 'card' }: { children: ReactNode; height?: number; presentation?: 'card' | 'fullScreenModal' }): React.JSX.Element {
  const [, redraw] = useState(0);
  setOptions.mockImplementation((options) => {
    bar = { ...bar, ...options };
    redraw((n) => n + 1);
  });
  const given = { tintColor: '#000', canGoBack: true };
  return (
    <HeaderHeightContext.Provider value={height}>
      <div data-testid="bar">
        {bar.headerLeft?.(given)}
        {typeof bar.headerTitle === 'function' ? bar.headerTitle({ ...given, children: '' }) : null}
        {bar.headerRight?.(given)}
      </div>
      {pageLayout({ children: <>{children}</>, route: { name: 'Badges' }, options: { presentation }, navigation: page })}
    </HeaderHeightContext.Provider>
  );
}

const show = (ui: React.JSX.Element) => renderWithProviders(ui);
const inBar = (name: string): HTMLElement | undefined => screen.queryAllByRole('button', { name }).find((b) => screen.getByTestId('bar').contains(b));

describe('the bar over a pushed page on an iPhone', () => {
  it('is the phone’s own, with its own way back and the page’s title', () => {
    show(<Stack><ScreenHeader title="Badges" onBack={backFrom(page)} /></Stack>);
    expect(bar).toMatchObject({ headerShown: true, headerTransparent: true, title: 'Badges', headerTitle: 'Badges' });
    expect(bar.headerLeft).toBeUndefined();
    expect(bar.headerBackVisible).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('never shows a page’s inner name where the page gives no title', () => {
    show(<Stack><ScreenHeader onBack={backFrom(page)} /></Stack>);
    expect(bar).toMatchObject({ title: '', headerTitle: '' });
  });

  it('takes the arrow’s place with its own when the page turns to a language read from the right', async () => {
    let choose: (locale: 'ar' | 'en') => void = () => undefined;
    function Turning(): React.JSX.Element {
      choose = useI18n().setLocale;
      return <ScreenHeader title="Badges" onBack={backFrom(page)} />;
    }
    show(<Stack><Turning /></Stack>);
    // The saved language is read first, and would undo a choice made before it.
    await act(async () => undefined);
    expect(bar.headerLeft).toBeUndefined();
    await act(async () => choose('ar'));
    const bars = screen.getByTestId('bar');
    fireEvent.click(await vi.waitFor(() => within(bars).getByTestId('header-back')));
    expect(page.goBack).toHaveBeenCalledTimes(1);
    // Turned back, the phone's own arrow is right again.
    await act(async () => choose('en'));
    expect(bar.headerLeft).toBeUndefined();
  });

  it('puts the app’s own button there when leaving asks first', () => {
    const ask = vi.fn();
    show(<Stack><ScreenHeader title="Quiz" onBack={ask} /></Stack>);
    fireEvent.click(inBar('Back')!);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('shows no way back on a page that has none', () => {
    show(<Stack><ScreenHeader title="Quiz" /></Stack>);
    expect(bar.headerBackVisible).toBe(false);
    expect(bar.headerLeft).toBeUndefined();
  });

  it('keeps search on a page to browse, and gives a child no empty place for it', () => {
    show(<Stack><ScreenHeader title="Badges" onBack={backFrom(page)} browse /></Stack>);
    expect(inBar('Search')).toBeTruthy();
    cleanup();
    bar = {};
    testAuth.user = { ...testAuth.user, kind: 'child' };
    show(<Stack><ScreenHeader title="Badges" onBack={backFrom(page)} browse /></Stack>);
    expect(bar.headerRight).toBeUndefined();
  });

  it('redraws a button of the page’s in place, without setting the bar again', () => {
    const calls: number[] = [];
    function Counting(): React.JSX.Element {
      const [n, setN] = useState(0);
      return (
        <ScreenHeader
          title="Badges"
          onBack={backFrom(page)}
          right={<HeaderButton icon="share" label={`Share ${n}`} onPress={() => { calls.push(n); setN(n + 1); }} />}
        />
      );
    }
    show(<Stack><Counting /></Stack>);
    const set = setOptions.mock.calls.length;
    fireEvent.click(inBar('Share 0')!);
    fireEvent.click(inBar('Share 1')!);
    expect(calls).toEqual([0, 1]);
    expect(setOptions.mock.calls.length - set).toBeLessThanOrEqual(2);
  });

  it('leaves room at the sides of a lone button for the bar’s own glass, so the two make a disc', () => {
    show(<Stack><ScreenHeader title="Quiz" onBack={vi.fn()} right={<HeaderButton icon="share" label="Share" onPress={vi.fn()} />} /></Stack>);
    for (const name of ['Back', 'Share']) expect(getComputedStyle(inBar(name)!)).toMatchObject({ width: '36px', height: '44px' });
    cleanup();
    show(<HeaderButton icon="share" label="Share" onPress={vi.fn()} />);
    expect(getComputedStyle(screen.getByRole('button', { name: 'Share' })).width).toBe('44px');
  });

  it('makes a name with a face a way into whoever it names', () => {
    const open = vi.fn();
    show(<Stack><ScreenHeader title="Rojda" titleAvatar={<></>} onTitlePress={open} onBack={backFrom(page)} /></Stack>);
    fireEvent.click(inBar('Rojda')!);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe('the bar when a page changes', () => {
  function Changing({ to }: { to: ReactNode }): React.JSX.Element {
    const [changed, setChanged] = useState(false);
    return (
      <>
        <button onClick={() => setChanged(true)}>change</button>
        {changed ? <div key="b">{to}</div> : <div key="a"><ScreenHeader title="Loading" onBack={backFrom(page)} /></div>}
      </>
    );
  }

  it('goes from one header to the next', () => {
    show(<Stack><Changing to={<ScreenHeader title="Rojda" onBack={backFrom(page)} />} /></Stack>);
    fireEvent.click(screen.getByText('change'));
    expect(bar).toMatchObject({ headerShown: true, title: 'Rojda' });
  });

  it('goes away with the last header', () => {
    show(<Stack><Changing to={null} /></Stack>);
    fireEvent.click(screen.getByText('change'));
    expect(bar.headerShown).toBe(false);
  });

  it('stays while the page itself closes', () => {
    const { unmount } = show(<Stack><ScreenHeader title="Badges" onBack={backFrom(page)} /></Stack>);
    unmount();
    expect(bar.headerShown).toBe(true);
  });
});

describe('the room under the bar', () => {
  const room = (): string => (screen.getByTestId('page').firstElementChild as HTMLElement).style.height;
  const at = (height: number): React.JSX.Element => (
    <Stack height={height}><div data-testid="page"><ScreenHeader title="Badges" onBack={backFrom(page)} /></div></Stack>
  );

  it('is the height the phone gives its bar, from the first draw on the next page', () => {
    const { rerender } = show(at(0));
    expect(room()).toBe('103px');
    act(() => rerender(at(103)));
    act(() => rerender(at(113)));
    expect(room()).toBe('113px');
    cleanup();
    show(at(103));
    expect(room()).toBe('113px');
  });
});

describe('a header where there is no such bar', () => {
  it('draws itself over the app, with its own way out', () => {
    const close = vi.fn();
    show(<Stack presentation="fullScreenModal"><ScreenHeader title="Quests" leading="close" onBack={close} /></Stack>);
    expect(setOptions).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalledTimes(1);
  });
});
