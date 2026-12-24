// @vitest-environment jsdom
import { act, cleanup, renderHook, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AA_NORMAL, contrastRatio } from '../a11y/contrast';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { DARK, LIGHT } from '../theme/palette';
import { Ticket, TicketBurst, TicketStamp, ticketTone, useChangedSinceMount } from './Ticket';

vi.mock('react-native', () => import('./testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('./testing/navigation'));

afterEach(() => {
  cleanup();
  patchReactNativeWeb({ reduceMotion: true });
});

const tick = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));

describe('ticketTone', () => {
  it('is a quiet tint whose glyph can be read on it, and grey once spent', () => {
    for (const colors of [LIGHT, DARK]) {
      const { face, ink } = ticketTone(colors);
      // Never the ink or the full accent, either of which outshines the face and the buttons beside it.
      expect([colors.primary, colors.accent]).not.toContain(face);
      expect(contrastRatio(ink, face), colors.scheme).toBeGreaterThanOrEqual(AA_NORMAL);
      const spent = ticketTone(colors, true);
      expect(spent.face).not.toBe(face);
      expect(spent.lip).toBeNull();
    }
  });
});

describe('useChangedSinceMount', () => {
  it('is false for what was there from the start, and true once it changes', () => {
    const { result, rerender } = renderHook(({ value }) => useChangedSinceMount(value), { initialProps: { value: 'pending' } });
    expect(result.current).toBe(false);
    rerender({ value: 'accepted' });
    expect(result.current).toBe(true);
  });

  it('takes the first value it was ready with as the start, not the empty one before it', () => {
    const { result, rerender } = renderHook(({ value, ready }) => useChangedSinceMount(value, ready), {
      initialProps: { value: null as string | null, ready: false },
    });
    rerender({ value: 'joined', ready: true });
    // A card that arrives already stamped was stamped before anyone looked.
    expect(result.current).toBe(false);
    rerender({ value: 'finished', ready: true });
    expect(result.current).toBe(true);
  });
});

describe('Ticket', () => {
  it('reads as what is written on it: the stub’s notches and perforation are not read out', () => {
    renderWithProviders(
      <Ticket punched stub={<Text>stub</Text>}>
        <Text>Nanê Germ</Text>
      </Ticket>,
    );
    expect(screen.getByText('Nanê Germ')).toBeTruthy();
    // The punched hole and the rule are decorative, hidden from screen readers.
    expect(document.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThan(0);
  });

  it('keeps a stamp’s words, so a screen reader hears "Joined" as it is seen', () => {
    renderWithProviders(<TicketStamp label="Joined" tone="success" land />);
    expect(screen.getByText('Joined')).toBeTruthy();
  });
});

describe('under Reduce Motion', () => {
  it('throws no sparks when a ticket is handed over', async () => {
    patchReactNativeWeb({ reduceMotion: true });
    const view = renderWithProviders(<TicketBurst fired={0} colour="#2E7D32" />);
    await tick();
    view.rerender(<TicketBurst fired={1} colour="#2E7D32" />);
    expect(view.container.querySelectorAll('[aria-hidden="true"]').length).toBe(0);
  });

  it('throws them otherwise', async () => {
    patchReactNativeWeb({ reduceMotion: false });
    const view = renderWithProviders(<TicketBurst fired={0} colour="#2E7D32" />);
    await tick();
    expect(view.container.querySelectorAll('[aria-hidden="true"]').length).toBe(1);
  });
});
