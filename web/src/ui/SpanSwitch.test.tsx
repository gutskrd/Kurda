import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../i18n/I18nProvider';
import { en } from '../i18n/en';
import { SpanSwitch, XpAmount, spanMeta, type XpSpan } from './SpanSwitch';
import { RankList, RankRow } from './RankRow';

/* The rankings' switch, usable by keyboard and screen reader, and the amounts the rows show. */

/** What a row reads as, leaving out the words inside a picture that is hidden from a screen reader. */
function readable(el: Element): string {
  const copy = el.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return copy.textContent ?? '';
}

/** The stylesheet, read from disk, since an imported stylesheet arrives empty in tests. */
interface FileSystem {
  readFileSync(file: URL, encoding: 'utf8'): string;
}
const fileSystem = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ fileSystem)) as FileSystem;
// beside this file, wherever the suite is run from
const here = import.meta.url;
const ranks = readFileSync(new URL('../styles/ranks.css', here), 'utf8');

/**
 * A page where things move: motion is on, each option stands 100 pixels on from the one before it, and every animation
 * asked for is noted against the element that plays it.
 */
function moving(reduced = false): Element[] {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduced && q.includes('reduced-motion'), addEventListener: () => undefined, removeEventListener: () => undefined }));
  const place = (el: HTMLElement) => (el.parentElement ? [...el.parentElement.children].indexOf(el) : 0);
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    return place(this) * 100;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => 100);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => 40);
  const played: Element[] = [];
  HTMLElement.prototype.animate = function (this: HTMLElement) {
    played.push(this);
    return { cancel: () => undefined, finished: new Promise(() => undefined) } as unknown as Animation;
  };
  return played;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
});

describe('the rankings switch’s lens', () => {
  const show = (value: XpSpan) => (
    <I18nProvider>
      <SpanSwitch value={value} onChange={() => undefined} />
    </I18nProvider>
  );

  it('lifts into a lens holding copies of the options to magnify, hidden from screen readers and out of reach', () => {
    const played = moving();
    const { rerender } = render(show('week'));
    const group = screen.getByRole('group', { name: en['rankings.span'] });
    const lens = group.querySelector('.seg-lens')!;
    expect(lens).toHaveAttribute('aria-hidden', 'true');
    expect(lens).toHaveAttribute('inert');
    rerender(show('all'));
    expect(played).toContain(lens);
    // A copy of the switch's options without their radios or names.
    const copy = lens.querySelector('[data-lens-copy]')!;
    expect(copy.querySelectorAll('.seg-btn')).toHaveLength(3);
    expect(copy.textContent).toContain(en['rankings.span.all']);
    expect(copy.querySelector('input, [id], [name]')).toBeNull();
    // It moves with the lens, on a ground of its own so the options beneath never show through.
    for (const el of lens.querySelectorAll('[data-lens-glass], [data-lens-copy], [data-lens-tint], [data-lens-rim]')) expect(played).toContain(el);
    expect(lens.querySelector<HTMLElement>('[data-lens-glass]')!.style.background).toMatch(/^rgb\(/);
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
  });

  it('draws no lens for a reader who asked for less transparency or more contrast', () => {
    const rule = /@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\) \{\s*\.seg-lens \{\s*display: none;/.exec(ranks);
    expect(rule).not.toBeNull();
  });

  it('stays empty and still under Reduce Motion, where the chosen ground is simply placed', () => {
    const played = moving(true);
    const { rerender } = render(show('week'));
    rerender(show('all'));
    const lens = screen.getByRole('group', { name: en['rankings.span'] }).querySelector('.seg-lens')!;
    expect(played).toEqual([]);
    for (const copy of lens.querySelectorAll('[data-lens-copy]')) expect(copy.childElementCount).toBe(0);
  });
});

describe('SpanSwitch', () => {
  it('offers this week, this season or all time as one choice of three, with the chosen one checked', async () => {
    const onChange = vi.fn();
    render(
      <I18nProvider>
        <SpanSwitch value="season" onChange={onChange} />
      </I18nProvider>,
    );
    const group = screen.getByRole('group', { name: en['rankings.span'] });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => readable(r.closest('label')!))).toEqual([en['rankings.span.week'], en['rankings.span.season'], en['rankings.span.all']]);
    expect(within(group).getByRole('radio', { name: en['rankings.span.season'] })).toBeChecked();

    await userEvent.click(within(group).getByRole('radio', { name: en['rankings.span.all'] }));
    expect(onChange).toHaveBeenCalledWith('all');
    // Choosing the current one changes nothing.
    onChange.mockClear();
    await userEvent.click(within(group).getByRole('radio', { name: en['rankings.span.season'] }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('draws one chosen ground for the switch, kept from screen readers, which follows the choice', () => {
    const show = (value: XpSpan) => (
      <I18nProvider>
        <SpanSwitch value={value} onChange={() => undefined} />
      </I18nProvider>
    );
    const { rerender } = render(show('week'));
    const group = screen.getByRole('group', { name: en['rankings.span'] });
    const capsules = group.querySelectorAll('.seg-capsule');
    expect(capsules).toHaveLength(1);
    expect(capsules[0]).toHaveAttribute('aria-hidden', 'true');
    rerender(show('season'));
    // The same element, moved rather than drawn again, so it can slide.
    expect(group.querySelector('.seg-capsule')).toBe(capsules[0]);
    expect(within(group).getByRole('radio', { name: en['rankings.span.season'] })).toBeChecked();
  });

  it('knows the board behind each time an address names, this week for any other', () => {
    expect(spanMeta('week').board).toBe('weekly_xp');
    expect(spanMeta('season').board).toBe('season_xp');
    expect(spanMeta('all').board).toBe('all_time_xp');
    for (const other of [null, 'zer', 'weekly_xp']) expect(spanMeta(other).key).toBe('week');
  });
});

describe('a leaderboard row', () => {
  it('shows the place, the face, the name and the XP', () => {
    const { container } = render(
      <I18nProvider>
        <MemoryRouter>
          <RankList label="board">
            <RankRow rank={1} name="dilan" href="/app/users/p1" avatarUrl={null} score={<XpAmount amount={12400} />} />
            <RankRow rank={2} name="azad" avatarUrl={null} score={<XpAmount amount={75} />} />
          </RankList>
        </MemoryRouter>
      </I18nProvider>,
    );
    const rows = screen.getAllByRole('listitem');
    expect(rows.map(readable)).toEqual(['1dilan12,400 XP', '2azad75 XP']);
    // A large amount is short to the eye, so a row never wraps.
    expect(rows[0]).toHaveTextContent('12.4K XP');
    expect(screen.getByRole('link', { name: 'dilan' })).toHaveAttribute('href', '/app/users/p1');
    // A face for every row, the silhouette where there is no picture.
    expect(container.querySelectorAll('.rank-face')).toHaveLength(2);
  });

  it('draws a dash, and no podium, for your own row below the cut of a board', () => {
    render(
      <I18nProvider>
        <MemoryRouter>
          <RankList>
            <RankRow rank={null} name="You" score={<XpAmount amount={35} />} me />
          </RankList>
        </MemoryRouter>
      </I18nProvider>,
    );
    const row = screen.getByRole('listitem');
    expect(row.querySelector('.rank-pos')!.textContent).toBe('–');
    expect(row).not.toHaveClass('is-podium');
    expect(row).toHaveClass('rank-me');
  });
});
