// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { memoryStore } from '../keyboard/deviceStore';
import { renderWithProviders } from '../reports/testing/harness';
import { testAuth } from '../reports/testing/auth';
import { SafetyNote } from './SafetyNote';

const someone = { ...testAuth.user };
afterEach(() => {
  cleanup();
  testAuth.user = { ...someone };
});

const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));

describe('the safety note in chats', () => {
  it('tells someone under 18 to keep contact details out and how to report and block, until they put it away', async () => {
    testAuth.user = { ...someone, id: 'teen', minor: true };
    const store = memoryStore();
    renderWithProviders(<SafetyNote kind="dm" store={store} />);
    expect(await screen.findByRole('heading', { name: 'Staying safe in chats' })).toBeTruthy();
    expect(screen.getByText(/Never share your phone number/)).toBeTruthy();
    expect(screen.getByText(/hold their message to report it/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('chat-safety-ok'));
    expect(screen.queryByTestId('chat-safety-dm')).toBeNull();
    expect(store.data.get('hevalo.chat-safety.dm.v1')).toBe('teen');
    cleanup();

    // Put away for conversations, it stays away there, and a group's first opening still shows it once.
    renderWithProviders(<SafetyNote kind="dm" store={store} />);
    await settle();
    expect(screen.queryByTestId('chat-safety-dm')).toBeNull();
    cleanup();
    renderWithProviders(<SafetyNote kind="group" store={store} />);
    expect(await screen.findByTestId('chat-safety-group')).toBeTruthy();
  });

  it('shows another account on the same phone the note afresh', async () => {
    testAuth.user = { ...someone, id: 'other-teen', minor: true };
    renderWithProviders(<SafetyNote kind="dm" store={memoryStore({ 'hevalo.chat-safety.dm.v1': 'teen' })} />);
    expect(await screen.findByTestId('chat-safety-dm')).toBeTruthy();
  });

  it('says nothing to an adult', async () => {
    testAuth.user = { ...someone, minor: false };
    renderWithProviders(<SafetyNote kind="group" store={memoryStore()} />);
    await settle();
    expect(screen.queryByTestId('chat-safety-group')).toBeNull();
  });
});
