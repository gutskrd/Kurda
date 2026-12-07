// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { forgetReach, reachOf } from '../testing/reach';
import { watchDialogs } from '../testing/dialogs';
import { KindChips, SortChip } from './ItemFilters';

/*
 * The shop's row of kinds: fingertip-tall chips in a sideways scroller, which would cut off whatever reaches past it.
 */

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  forgetReach();
});

describe('a row of kinds', () => {
  it('lets each chip answer a finger above and below it, with room for that inside the row', () => {
    renderWithProviders(
      <KindChips
        label="Kinds"
        value="all"
        onChange={() => undefined}
        options={[
          { key: 'all', label: 'All', count: 3 },
          { key: 'icon', label: 'Icons', count: 3 },
        ]}
      />,
    );
    expect(reachOf('All')).toEqual({ top: 2, bottom: 2, left: 0, right: 0 });
    // The row is padded by the reach and the box around its scroller pulled back by as much, so nothing moves.
    const row = screen.getByRole('radio', { name: 'All' }).parentElement!;
    expect(getComputedStyle(row).paddingTop).toBe('2px');
    expect(getComputedStyle(row).paddingBottom).toBe('2px');
    const outer = row.closest('[data-testid="fade-edges"]')!;
    expect(getComputedStyle(outer).marginTop).toBe('-2px');
    expect(getComputedStyle(outer).marginBottom).toBe('-2px');
  });
});

describe('the order', () => {
  it('says the order now on its chip and offers all four from a menu, changing it once picked', () => {
    const dialogs = watchDialogs();
    const onChange = vi.fn();
    renderWithProviders(<SortChip value="featured" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sort: Featured' }));
    expect(dialogs.title(0)).toBe('Sort by');
    expect(dialogs.choices(0)).toEqual(['Featured', 'Price: low to high', 'Price: high to low', 'Name A–Z', 'Cancel']);
    dialogs.press(0, 'Name A–Z');
    expect(onChange).toHaveBeenCalledWith('name');
  });
});
