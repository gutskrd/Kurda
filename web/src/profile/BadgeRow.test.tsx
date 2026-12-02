import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BadgePill } from './BadgeRow';
import { renderApp } from '../test/utils';

const tree = { species: 'hinar', stage: 4, health: 'fresh', age: 30, harvests: 2 } as const;
const badge = (key: string) => ({ key, family: 'learning', tier: 1, tierKey: 'sifir' }) as const;

describe('the badge row beside the handle', () => {
  it('holds the top three, the chosen badges first, and counts the rest', () => {
    const badges = ['ders', 'agir', 'roj', 'dubare', 'rewi', 'bekemasi'].map(badge);
    renderApp(<BadgePill league="cem" tree={tree} badges={badges} title="Hamo’s collection" onOpen={() => {}} />);
    const pill = screen.getByRole('button', { name: 'Hamo’s collection, Badges: 6' });
    expect(pill.querySelectorAll('.bdg-pill-icon')).toHaveLength(3);
    expect(pill.querySelector('.bdg-pill-icon .art-league')).toBeNull();
    expect(pill.querySelector('.bdg-pill-more')).toHaveTextContent('+5');
  });

  it('is one button that opens the collection', async () => {
    const open = vi.fn();
    renderApp(<BadgePill badges={[badge('ders')]} title="Your collection" own onOpen={open} />);
    await userEvent.click(screen.getByRole('button', { name: 'Your collection, Badges: 1' }));
    expect(open).toHaveBeenCalledOnce();
  });

  it('shows nobody else’s empty row, and keeps your own as a quiet way to what there is to earn', () => {
    const { container, unmount } = renderApp(<BadgePill badges={[]} title="Hamo’s collection" onOpen={() => {}} />);
    expect(container.querySelector('.bdg-pill')).toBeNull();
    unmount();
    renderApp(<BadgePill badges={[]} own title="Your collection" onOpen={() => {}} />);
    const pill = screen.getByRole('button', { name: 'Your collection, Badges: 0' });
    expect(pill).toHaveClass('is-quiet');
    expect(pill).toHaveTextContent('Badges');
  });

  it('ends with their giver’s seal, small, once they have given anyone a gift, beyond the three it holds', () => {
    const badges = ['ders', 'agir', 'roj', 'dubare'].map(badge);
    const { unmount } = renderApp(<BadgePill badges={badges} giverSeal={4} title="Hamo’s collection" onOpen={() => {}} />);
    const pill = screen.getByRole('button', { name: 'Hamo’s collection, Badges: 4, Giver’s seal: Semawer' });
    const seal = pill.querySelector('.bdg-pill-seal svg')!;
    expect(seal.getAttribute('width')).toBe('26');
    expect(pill.querySelectorAll('.bdg-pill-icon:not(.bdg-pill-seal)')).toHaveLength(3);
    expect(pill.lastElementChild?.querySelector('.bdg-pill-seal')).not.toBeNull();
    unmount();
    // a seal alone is still a row to open, and a level that is not one shows nothing
    const { unmount: gone } = renderApp(<BadgePill badges={[]} giverSeal={1} title="Hamo’s collection" onOpen={() => {}} />);
    expect(screen.getByRole('button', { name: 'Hamo’s collection, Badges: 0, Giver’s seal: Çay' })).not.toHaveClass('is-quiet');
    gone();
    const { container } = renderApp(<BadgePill badges={[]} giverSeal={9} title="Hamo’s collection" onOpen={() => {}} />);
    expect(container.querySelector('.bdg-pill')).toBeNull();
  });
});
