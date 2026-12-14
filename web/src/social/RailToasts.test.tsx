import { describe, it, expect, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { RailToasts } from './RailToasts';
import type { Arrival } from './useSocialRail';

const arrival = (over: Partial<Arrival> = {}): Arrival => ({
  key: 'n1',
  kind: 'notification',
  title: 'A new badge',
  body: 'You earned Agir.',
  who: null,
  ...over,
});

/** A toast with a picture shows once the picture's code has arrived. */
const shown = async (a: Arrival) => {
  const before = document.querySelectorAll('.rail-toasts').length;
  render(<RailToasts arrivals={[a]} onDismiss={vi.fn()} onOpen={vi.fn()} />);
  // The toasts live in the column of notices on the page, not inside what was rendered; the newest list is this one.
  await waitFor(() => expect(document.querySelectorAll('.rail-toasts')[before]?.querySelector('.rail-toast')).toBeTruthy());
  return document.querySelectorAll('.rail-toasts')[before]!;
};

describe('RailToasts', () => {
  it('draws a badge’s own medal, lit and sparkling, instead of a bell', async () => {
    const toast = await shown(arrival({ picture: { kind: 'badge', key: 'agir', tier: 2 } }));
    expect(toast.querySelector('.rail-toast.is-reward')).not.toBeNull();
    expect(toast.querySelector('.rail-toast-icon .note-picture--badge svg')).not.toBeNull();
    expect(toast.querySelector('.rail-toast-glow .note-picture--badge')).not.toBeNull();
    expect(toast.querySelectorAll('.rail-toast-spark')).toHaveLength(3);
  });

  it('lights a league’s emblem the same way', async () => {
    const toast = await shown(arrival({ title: 'Promoted', picture: { kind: 'league', tier: 'gol' } }));
    expect(toast.querySelector('.rail-toast.is-reward .note-picture--league svg')).not.toBeNull();
  });

  it('puts no empty mark on a notification’s corner', async () => {
    const badge = await shown(arrival({ picture: { kind: 'badge', key: 'agir', tier: 1 } }));
    expect(badge.querySelector('.rail-toast-kind')).toBeNull();
    const plain = await shown(arrival({ key: 'n2', title: 'News', picture: null }));
    expect(plain.querySelector('.rail-toast-kind')).toBeNull();
    expect(plain.querySelector('.rail-toast.is-reward')).toBeNull();
  });

  it('shows a letter’s envelope without the reward’s glow', async () => {
    const toast = await shown(arrival({ title: 'A letter', picture: { kind: 'letter' } }));
    expect(toast.querySelector('.rail-toast-icon.has-picture .note-picture--letter')).not.toBeNull();
    expect(toast.querySelector('.rail-toast-glow')).toBeNull();
  });

  it('keeps the invite’s mark on its corner', async () => {
    const toast = await shown(arrival({ kind: 'challenge', title: 'A game invite' }));
    expect(toast.querySelector('.rail-toast-kind svg')).not.toBeNull();
  });
});
