// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-clipboard', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
// Deleting the account has its own confirmation and tests (auth/useConfirmDelete); here it is only asked for.
const confirmDelete = vi.hoisted(() => vi.fn());
vi.mock('../auth/useConfirmDelete', () => ({ useConfirmDelete: () => ({ ask: confirmDelete, sheet: null }) }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Linking } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fadeOut } from '../testing/sheets';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { ReconsentPrompt } from './ReconsentPrompt';

patchReactNativeWeb({ reduceMotion: true });

// A phone's screen: jsdom's window has no height, and a sheet's heights are shares of it.
Object.defineProperty(window, 'visualViewport', { value: { height: 800, width: 390, scale: 1 }, configurable: true });
window.dispatchEvent(new Event('resize'));

const FULL = { ...testAuth.user };
const TITLE = 'We’ve updated our Terms and Privacy policy';

afterEach(() => {
  cleanup();
  testAuth.user = FULL;
  testAuth.fromPhone = false;
  testAuth.client = fakeClient();
  confirmDelete.mockReset();
  vi.restoreAllMocks();
});

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

describe('agreeing again after the terms changed', () => {
  it('asks a member whose agreement is out of date, and agreeing records it and reads the account again', async () => {
    testAuth.user = { ...FULL, needsReconsent: true };
    const client = fakeClient({ 'POST /me/consent': ok({ user: { ...FULL, needsReconsent: false } }) });
    testAuth.client = client;
    const refresh = vi.fn(async () => undefined);
    testAuth.refreshUser = refresh;
    renderWithProviders(<ReconsentPrompt />);
    expect(screen.getByRole('heading', { name: TITLE })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Agree and continue' }));
    await settle();
    expect(client.calls).toContainEqual({ method: 'POST', path: '/me/consent', body: { acceptPolicy: true } });
    expect(refresh).toHaveBeenCalled();
    fadeOut('reconsent-agree');
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull();
  });

  it('says so when agreeing did not go through, and stays open', async () => {
    testAuth.user = { ...FULL, needsReconsent: true };
    testAuth.client = fakeClient({ 'POST /me/consent': fail({ status: 500, kind: 'server' }) });
    renderWithProviders(<ReconsentPrompt />);
    fireEvent.click(screen.getByRole('button', { name: 'Agree and continue' }));
    await settle();
    expect(screen.getByText('That didn’t go through. Please try again.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: TITLE })).toBeTruthy();
  });

  it('opens both pages from the website, and offers deleting the account instead', async () => {
    testAuth.user = { ...FULL, needsReconsent: true };
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<ReconsentPrompt />);
    fireEvent.click(screen.getByRole('link', { name: 'Terms of use' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://hevalo.app/terms?in=app&l=en'));
    fireEvent.click(screen.getByRole('link', { name: 'Privacy policy' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://hevalo.app/privacy?in=app&l=en'));
    fireEvent.click(screen.getByRole('button', { name: 'I don’t agree: delete my account' }));
    expect(confirmDelete).toHaveBeenCalledTimes(1);
  });

  it('asks nothing of a member who agreed, or of a child’s profile, whose parent agreed for it', () => {
    testAuth.user = { ...FULL, needsReconsent: false };
    renderWithProviders(<ReconsentPrompt />);
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull();
    cleanup();
    testAuth.user = { ...FULL, kind: 'child', needsReconsent: true };
    renderWithProviders(<ReconsentPrompt />);
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull();
  });

  it('reads the account once when the session does not say yet', async () => {
    testAuth.user = { ...FULL };
    const refresh = vi.fn(async () => undefined);
    testAuth.refreshUser = refresh;
    const view = renderWithProviders(<ReconsentPrompt />);
    await settle();
    view.rerender(<ReconsentPrompt />);
    await settle();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('leaves it to the read under way while the app stands on the account the phone kept', async () => {
    testAuth.user = { ...FULL };
    testAuth.fromPhone = true;
    const refresh = vi.fn(async () => undefined);
    testAuth.refreshUser = refresh;
    renderWithProviders(<ReconsentPrompt />);
    await settle();
    expect(refresh).not.toHaveBeenCalled();
  });
});
