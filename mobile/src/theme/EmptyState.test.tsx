// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('./Pressable', () => import('../testing/reach'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { forgetReach, reachOf } from '../testing/reach';
import { en } from '../i18n/catalogues/en';
import { EMPTY_FILES } from './emptyFiles';
import { EmptyState } from './EmptyState';
import { ErrorRetry } from './glass';

// The ways out stand alone on an empty screen, so they reach past their edges, and share the gap between them.

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  forgetReach();
});

describe('how far an empty screen’s ways out answer a finger', () => {
  it('lets both reach 8 to the sides and half the 8pt gap between them up and down', () => {
    const find = vi.fn();
    const write = vi.fn();
    renderWithProviders(<EmptyState scene="duck" title="Nothing here yet" action={{ label: 'Find people', onPress: find }} secondary={{ label: 'Write something', onPress: write }} />);
    expect(reachOf('Find people')).toEqual({ top: 4, bottom: 4, left: 8, right: 8 });
    expect(reachOf('Write something')).toEqual({ top: 4, bottom: 4, left: 8, right: 8 });
    fireEvent.click(screen.getByRole('button', { name: 'Find people' }));
    fireEvent.click(screen.getByRole('button', { name: 'Write something' }));
    expect(find).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('gives a screen that could not load the same reach on its Try again', () => {
    renderWithProviders(<ErrorRetry onRetry={() => undefined} />);
    const retry = screen.getByRole('button');
    expect(reachOf(retry.getAttribute('aria-label')!)).toEqual({ top: 4, bottom: 4, left: 8, right: 8 });
  });
});

describe('what an empty screen says', () => {
  it('shows its scene as decoration, with nothing to read out and no tap of its own', () => {
    renderWithProviders(<EmptyState scene="cat" title="Nothing here yet" />);
    expect(screen.getByTestId('empty-scene-cat')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Nothing here yet' })).toBeTruthy();
  });

  it('says the scene’s own line, lets what the reader needs to know take its place, and keeps both where asked', () => {
    const own = en['empty.cat'];
    const { unmount } = renderWithProviders(<EmptyState scene="cat" title="Nothing here yet" />);
    expect(screen.getByText(own)).toBeTruthy();
    unmount();
    const told = renderWithProviders(<EmptyState scene="cat" title="Nothing here yet" body="Lifted bans show here." />);
    expect(screen.queryByText(own)).toBeNull();
    expect(screen.getByText('Lifted bans show here.')).toBeTruthy();
    told.unmount();
    renderWithProviders(<EmptyState scene="cat" title="Nothing here yet" body="Lifted bans show here." both />);
    expect(screen.getByText(own)).toBeTruthy();
    expect(screen.getByText('Lifted bans show here.')).toBeTruthy();
  });

  it('has a line for every scene', () => {
    for (const name of Object.keys(EMPTY_FILES)) expect(en[`empty.${name}` as keyof typeof en], name).toBeTruthy();
  });
});
