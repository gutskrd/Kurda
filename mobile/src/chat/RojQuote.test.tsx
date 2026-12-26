// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { ChatRoj } from '@kurda/shared';
import type { ChatMessage } from '../gifts/api';
import { navigation } from '../play/testing/navigation';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { MessageRow } from './MessageRow';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => navigation.navigate.mockReset());
afterEach(cleanup);

const DAY: ChatRoj = { id: 'r1', kind: 'photo', picture: 'https://pictures.example/r1.jpg', ground: null, card: null, open: true, memoryId: null };
const LONE = { first: true, last: true, timed: false, day: null };

function show(roj: Partial<ChatRoj> | null, { mine = false, body = 'Çiqas xweş e', other = { id: 'u2', name: 'Rojda' } as { id: string; name: string } | null } = {}): void {
  const message = { id: 'm1', senderId: mine ? 'me' : 'u2', username: 'x', body, kind: 'text', createdAt: '2026-05-01T10:00:00Z', roj: roj && { ...DAY, ...roj } };
  renderWithProviders(<MessageRow message={message as unknown as ChatMessage} mine={mine} place={LONE as never} senderName="Rojda" other={other ?? undefined} onOpenGift={() => undefined} onFaceGone={() => undefined} onReactors={() => undefined} onQuote={() => undefined} />);
}

describe('a message that answers someone’s day', () => {
  it('has the day over it, which opens at that very picture', () => {
    show({}, { mine: true });
    expect(screen.getByText('Rojda’s day')).toBeTruthy();
    expect(screen.getByText('Çiqas xweş e')).toBeTruthy();
    const quote = screen.getByTestId('roj-quote');
    expect(quote.getAttribute('aria-label')).toBe('Rojda’s day, Çiqas xweş e');
    fireEvent.click(quote);
    expect(navigation.navigate).toHaveBeenCalledWith('Roj', { userId: 'u2', itemId: 'r1' });
  });

  it('opens your own day when they answered you', () => {
    show({ kind: 'words', picture: null, ground: 'tea' });
    expect(screen.getByText('Your day')).toBeTruthy();
    fireEvent.click(screen.getByTestId('roj-quote'));
    expect(navigation.navigate).toHaveBeenCalledWith('Roj', { itemId: 'r1' });
  });

  it('opens a kept day from its memory', () => {
    show({ memoryId: 'k1' }, { mine: true });
    fireEvent.click(screen.getByTestId('roj-quote'));
    expect(navigation.navigate).toHaveBeenCalledWith('Roj', { userId: 'u2', memoryId: 'k1', itemId: 'r1' });
  });

  it('is one quiet line once the day is over, with nothing to press', () => {
    show({ open: false, kind: null, picture: null });
    expect(screen.getByText('This day is over.')).toBeTruthy();
    expect(screen.getByText('Çiqas xweş e')).toBeTruthy();
    expect(screen.queryByTestId('roj-quote')).toBeNull();
  });

  it('is a plain message without a day, and in a group', () => {
    show(null);
    expect(screen.queryByTestId('roj-quote')).toBeNull();
    cleanup();
    show({}, { other: null });
    expect(screen.queryByTestId('roj-quote')).toBeNull();
    expect(screen.getByText('Çiqas xweş e')).toBeTruthy();
  });
});
