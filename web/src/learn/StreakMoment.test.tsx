import { afterEach, describe, expect, it, vi } from 'vitest';
// The fire as its props: how big it burns and what it grows from.
vi.mock('../components/Fire', () => import('../test/fireProbe'));
import { act, fireEvent, render, screen } from '@testing-library/react';
import { FIRE_GREW_READ_MS, FIRE_GROW, FLAME_IGNITE, flameMoment, streakReveal } from '@kurda/shared';
import { I18nProvider } from '../i18n/I18nProvider';
import { onLessonSound, resetLessonSounds } from '../lib/sounds';
import { preloadCatalogue } from '../i18n/catalogues';
import { StreakFlame, StreakWeek } from './StreakMoment';
import type { Streak } from './types';

/*
 * The streak kept today: the flame that rolls the day on and grows the fire, and the week card under the medal with each
 * day's state (starting on the reader's first weekday, right to left in Soranî), Hevalo's word and the fire's stage.
 */

const week: Streak = {
  current: 4,
  longest: 30,
  lastActiveOn: '2026-10-29',
  freezeProgress: 3,
  sessionsPerFreeze: 5,
  // Thursday 29 October: Monday and Wednesday learned, Tuesday kept by a freeze, Saturday the 24th too.
  today: '2026-10-29',
  recent: [
    { date: '2026-10-24', kind: 'learned' },
    { date: '2026-10-26', kind: 'learned' },
    { date: '2026-10-27', kind: 'frozen' },
    { date: '2026-10-29', kind: 'learned' },
  ],
};

function inLanguage(ui: React.ReactNode): void {
  render(<I18nProvider>{ui}</I18nProvider>);
}

async function speak(locale: string): Promise<void> {
  localStorage.setItem('hevalo_locale', locale);
  await preloadCatalogue();
}

/** Each day of the week as a screen reader hears it, in order. */
const days = (): string[] => screen.getAllByRole('listitem').map((li) => li.getAttribute('aria-label') ?? '');

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('the week', () => {
  it('starts on Monday in English, with each day learned, kept by a freeze, missed or still to come', () => {
    inLanguage(<StreakWeek streak={week} />);
    expect(screen.getByRole('list', { name: 'This week' })).toBeInTheDocument();
    expect(days()).toEqual([
      'Monday: learned',
      'Tuesday: kept by a freeze',
      'Wednesday: no lesson',
      'Thursday: learned today',
      'Friday: still to come',
      'Saturday: still to come',
      'Sunday: still to come',
    ]);
    // Today is marked as well as named.
    expect(screen.getAllByRole('listitem')[3]).toHaveClass('is-today', 'is-learned');
  });

  it('rings today without a check while it is still to learn', () => {
    inLanguage(<StreakWeek streak={{ ...week, recent: week.recent!.filter((d) => d.date !== '2026-10-29') }} />);
    expect(days()[3]).toBe('Thursday: today');
    expect(screen.getAllByRole('listitem')[3]).toHaveClass('is-today');
  });

  it('starts on Saturday in a Kurdish interface, the days named as the course teaches them', async () => {
    await speak('ku');
    inLanguage(<StreakWeek streak={week} />);
    expect(days()).toEqual([
      'Şemî: fêr bûyî',
      'Yekşem: wane tune bû',
      'Duşem: fêr bûyî',
      'Sêşem: bi cemidandinê hat parastin',
      'Çarşem: wane tune bû',
      'Pêncşem: îro fêr bûyî',
      'În: hîn nehatiye',
    ]);
    expect(screen.getByText('Ş')).toBeInTheDocument();
  });

  it('runs right to left in Sorani, Saturday first in reading order', async () => {
    await speak('ckb');
    inLanguage(<StreakWeek streak={week} />);
    expect(document.documentElement.dir).toBe('rtl');
    expect(days()[0]).toBe('شەممە: فێربوویت');
    expect(days()[6]).toBe('هەینی: هێشتا نەهاتووە');
  });

  it('heads the days with their initials in Arabic, whose short names are the whole names, and says them in full', async () => {
    await speak('ar');
    inLanguage(<StreakWeek streak={week} />);
    const heads = [...document.querySelectorAll('.end-day-name')].map((el) => el.textContent ?? '');
    expect(heads).toHaveLength(7);
    for (const head of heads) expect([...head]).toHaveLength(1);
    expect(days()[0]).toMatch(/^السبت/);
  });

  it('names the fire stage under the streak, and the next one as a near goal', () => {
    const stage = (current: number): string | null => {
      inLanguage(<StreakWeek streak={{ ...week, current }} />);
      const line = document.querySelector('.end-week-stage')?.textContent ?? null;
      document.body.innerHTML = '';
      return line;
    };
    expect(stage(1)).toBe('Spark · a little flame at 3 days');
    expect(stage(5)).toBe('Little flame · a campfire at 7 days');
    expect(stage(12)).toBe('Campfire · a big fire at 14 days');
    expect(stage(45)).toBe('Bonfire · a blaze at 100 days');
    // At the biggest there is, simply its name.
    expect(stage(400)).toBe('Newroz fire');
  });

  it('names the stage in Sorani too', async () => {
    await speak('ckb');
    inLanguage(<StreakWeek streak={{ ...week, current: 12 }} />);
    expect(document.querySelector('.end-week-stage')).toHaveTextContent('ئاگری کەمپ · ئاگرێکی گەورە لە ڕۆژی ١٤دا');
  });

  it('leaves the week out rather than guess it when the server does not say what today is', () => {
    inLanguage(<StreakWeek streak={{ ...week, today: undefined, recent: undefined }} />);
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    // The rest is all there.
    expect(screen.getByRole('heading', { name: '4-day streak' })).toBeInTheDocument();
    expect(screen.getByText('3 of 5 sessions to your next freeze')).toBeInTheDocument();
  });

  it('hands over the streak’s medal on one card, with the streak in words and Hevalo’s word for the day it is', () => {
    inLanguage(<StreakWeek streak={week} />);
    // The medal stands over the card: a picture beside words that already say it, so it is not read out twice.
    const medal = document.querySelector('.streak-card .streak-card-medal');
    expect(medal).toHaveAttribute('aria-hidden', 'true');
    expect(medal?.querySelector('svg')).toBeInTheDocument();
    expect(screen.getByText('Another day of learning done. See you again tomorrow!')).toBeInTheDocument();
    // The heading takes the word along, for whoever lands on it.
    expect(screen.getByRole('heading', { name: '4-day streak' })).toHaveAccessibleDescription('Another day of learning done. See you again tomorrow!');
    // Over the card, the painting of the hour, unread: the day's work earns it here rather than on Home.
    expect(document.querySelector('.streak-panel > .today-scene')).toHaveAttribute('aria-hidden', 'true');
  });

  it('gives a day learned a gold medal, a day a freeze kept an ice one, and every other day its date', () => {
    inLanguage(<StreakWeek streak={week} />);
    const cells = screen.getAllByRole('listitem');
    const mark = (i: number): Element => cells[i]!.querySelector('.end-day-mark')!;
    // Monday the 26th learned, Tuesday kept by a freeze.
    expect(mark(0).querySelector('.art-medal')).toHaveClass('is-learned');
    expect(mark(1).querySelector('.art-medal')).toHaveClass('is-frozen');
    // Wednesday went by: its date, and nothing said against it.
    expect(mark(2)).toHaveTextContent('28');
    expect(mark(2).querySelector('svg')).toBeNull();
    // Today, learned: the medal; the days to come: their dates.
    expect(mark(3).querySelector('.art-medal')).toHaveClass('is-learned');
    expect([4, 5, 6].map((i) => mark(i).textContent)).toEqual(['30', '31', '1']);
    // The names are a calendar's short ones.
    expect(cells.map((li) => li.querySelector('.end-day-name')?.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  });
});

describe('the card coming alive', () => {
  const plan = streakReveal(false);

  it('opens on yesterday: the medal grey under the gold one, the number as it was, ready to roll on', () => {
    inLanguage(<StreakWeek streak={week} />);
    const medal = document.querySelector('.streak-medal-turn')!;
    // One medal changing colour: yesterday's in grey, and today's over it, which fades in as it turns.
    expect(medal.querySelector(':scope > .art-medal')).toHaveClass('is-unlit');
    expect(medal.querySelector('.streak-medal-lit .art-medal')).not.toHaveClass('is-unlit');
    // The digit that changes turns from 3 to 4 in its own column, as the medal comes down.
    const title = screen.getByRole('heading', { name: '4-day streak' });
    expect(title.querySelector('.roll-column')).toHaveTextContent('34');
    expect(title.querySelector('.roll')).toHaveStyle({ '--roll-delay': `${plan.countAtMs}ms` });
    expect(title).toHaveTextContent('4-day streak');
  });

  it('times every part of the card from the one plan both apps follow', () => {
    inLanguage(<StreakWeek streak={week} />);
    expect(document.querySelector('.end-week')).toHaveStyle({
      '--light-at': `${plan.lightAtMs}ms`,
      '--count-at': `${plan.countAtMs}ms`,
      '--words-at': `${plan.wordsAtMs}ms`,
      '--week-at': `${plan.weekAtMs}ms`,
      '--day-step': `${plan.dayStepMs}ms`,
      '--after-at': `${plan.afterAtMs}ms`,
    });
    // The app's one celebration bursts out of the medal as it turns to gold.
    expect(document.querySelector('.streak-card-medal')).toHaveStyle({ '--celebrate-ring-delay': `${plan.burstAtMs}ms` });
    expect(document.querySelector('.streak-card-medal')).toHaveClass('is-playing');
  });

  it('is heard once, as the medal turns to gold, and settles by itself when everything has arrived', () => {
    vi.useFakeTimers();
    resetLessonSounds();
    const heard: string[] = [];
    const stop = onLessonSound((s) => heard.push(s));
    const onSettled = vi.fn();
    inLanguage(<StreakWeek streak={week} onSettled={onSettled} />);
    act(() => vi.advanceTimersByTime(plan.burstAtMs - 10));
    expect(heard).toEqual([]);
    act(() => vi.advanceTimersByTime(10));
    expect(heard).toEqual(['reward']);
    expect(document.querySelector('.end-week')).not.toHaveClass('is-settled');
    act(() => vi.advanceTimersByTime(plan.overMs));
    expect(document.querySelector('.end-week')).toHaveClass('is-settled');
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(heard).toEqual(['reward']);
    stop();
  });

  it('finishes at once on a click: everything where it ends, heard all the same, and only once', () => {
    vi.useFakeTimers();
    // The chime clock drops chimes too close together, and the previous test ran its clock on by seconds.
    resetLessonSounds();
    const heard: string[] = [];
    const stop = onLessonSound((s) => heard.push(s));
    const onSettled = vi.fn();
    inLanguage(<StreakWeek streak={week} onSettled={onSettled} />);
    // A moment in, while the medal is still grey.
    act(() => vi.advanceTimersByTime(300));
    fireEvent.click(screen.getByRole('heading', { name: '4-day streak' }));
    expect(document.querySelector('.end-week')).toHaveClass('is-settled');
    expect(document.querySelector('.streak-card-medal')).toHaveClass('is-done');
    expect(heard).toEqual(['reward']);
    expect(onSettled).toHaveBeenCalledTimes(1);
    // The timers it would have run by change nothing more.
    act(() => vi.advanceTimersByTime(plan.overMs + 100));
    expect(heard).toEqual(['reward']);
    expect(onSettled).toHaveBeenCalledTimes(1);
    stop();
  });

  it('after the flame, stands at today’s number and keeps quiet: the flame rolled it and was heard', () => {
    vi.useFakeTimers();
    resetLessonSounds();
    const heard: string[] = [];
    const stop = onLessonSound((s) => heard.push(s));
    inLanguage(<StreakWeek streak={{ ...week, current: 7 }} afterFlame />);
    expect(screen.getByRole('heading', { name: '7-day streak' }).querySelector('.roll-column')).toBeNull();
    act(() => vi.advanceTimersByTime(plan.overMs + 100));
    expect(heard).toEqual([]);
    stop();
  });

  it('goes when the way on is taken', () => {
    const { rerender } = render(
      <I18nProvider>
        <StreakWeek streak={week} />
      </I18nProvider>,
    );
    expect(document.querySelector('.end-week')).not.toHaveClass('is-leaving');
    rerender(
      <I18nProvider>
        <StreakWeek streak={week} leaving />
      </I18nProvider>,
    );
    expect(document.querySelector('.end-week')).toHaveClass('is-leaving');
  });

  it('only cross-fades for a reader who asked for less motion: no sparks, and nothing travels', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }));
    const still = streakReveal(true);
    inLanguage(<StreakWeek streak={week} />);
    expect(document.querySelector('.end-week')).toHaveClass('is-still');
    expect(document.querySelector('.streak-medal-sparks')).toBeNull();
    expect(document.querySelector('.end-week')).toHaveStyle({ '--week-at': `${still.weekAtMs}ms`, '--after-at': `${still.afterAtMs}ms` });
    expect(screen.getByRole('heading', { name: '4-day streak' }).querySelector('.roll')).toHaveClass('is-fading');
  });
});

describe('the flame', () => {
  it('rolls the day on from yesterday, says the day it is, and moves on by itself', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    inLanguage(<StreakFlame streak={week} onDone={onDone} />);
    const day = screen.getByRole('heading', { name: '4-day streak' });
    expect(day).toHaveFocus();
    // The digit that changes turns from 3 to 4 in its own column, as the fire lights.
    expect(day.querySelector('.roll-column')).toHaveTextContent('34');
    expect(day.querySelector('.roll')).toHaveStyle({ '--roll-delay': `${FLAME_IGNITE.atMs}ms` });
    const { overMs } = flameMoment(4);
    act(() => vi.advanceTimersByTime(overMs - 10));
    expect(onDone).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(10));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('opens dim on yesterday, then lights: the warm light floods out from the fire as a ring bursts out of it and sparks fly', () => {
    inLanguage(<StreakFlame streak={week} onDone={vi.fn()} />);
    const screenOf = document.querySelector('.end-flame') as HTMLElement;
    // When it lights, how faint it is till then, and the pop's poses, for the stylesheet.
    expect(screenOf).toHaveStyle({ '--ignite-at': `${FLAME_IGNITE.atMs}ms`, '--ignite-dim': String(FLAME_IGNITE.dim), '--pop-1': 'scale(1.1, 0.84)' });
    // The warm light round the fire, the ring and the sparks all with it.
    const art = screenOf.querySelector('.end-flame-art')!;
    expect(art.querySelector('.end-flame-flood')).toBeInTheDocument();
    expect(art.querySelector('.celebrate-ring')).toBeInTheDocument();
    expect(art.querySelectorAll('.celebrate-fleck').length).toBeGreaterThan(0);
    // The sparks are thrown once it has lit, not before.
    const thrown = [...art.querySelectorAll<HTMLElement>('.celebrate-fleck')].map((f) => parseInt(f.style.animationDelay, 10));
    expect(Math.min(...thrown)).toBeGreaterThanOrEqual(FLAME_IGNITE.atMs);
    // The fire framed, so the day sits under its logs at every stage.
    expect(screen.getByTestId('fire')).toHaveAttribute('data-framed', 'true');
  });

  it('draws the spark of the first day closer than the fire of a year', () => {
    const size = (current: number): number => {
      inLanguage(<StreakFlame streak={{ ...week, current }} onDone={vi.fn()} />);
      const drawn = Number(screen.getByTestId('fire').getAttribute('data-size'));
      document.body.innerHTML = '';
      return drawn;
    };
    expect(size(1)).toBeCloseTo(size(400) * flameMoment(1).zoom, 6);
    expect(size(12)).toBe(size(400));
  });

  it('turns only the digits that change', () => {
    inLanguage(<StreakFlame streak={{ ...week, current: 10 }} onDone={vi.fn()} />);
    const columns = [...document.querySelectorAll('.roll-column')].map((c) => c.textContent);
    // 9 → 10: a digit appears in front, and the last turns from 9 to 0.
    expect(columns).toEqual([' 1', '90']);
    inLanguage(<StreakFlame streak={{ ...week, current: 12 }} onDone={vi.fn()} />);
    expect([...document.querySelectorAll('.roll')].at(-1)!.querySelectorAll('.roll-column')).toHaveLength(1);
  });

  it('moves on at once on a click, Enter or Escape', () => {
    const onDone = vi.fn();
    inLanguage(<StreakFlame streak={week} onDone={onDone} />);
    fireEvent.click(screen.getByRole('heading', { name: '4-day streak' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onDone).toHaveBeenCalledTimes(3);
  });

  it('grows the fire from yesterday on the day it grew, says what it grew into as it lands, and stays to be read', () => {
    vi.useFakeTimers();
    const heard: string[] = [];
    const stop = onLessonSound((s) => heard.push(s));
    const onDone = vi.fn();
    inLanguage(<StreakFlame streak={{ ...week, current: 7 }} onDone={onDone} />);
    const fire = screen.getByTestId('fire');
    expect(fire).toHaveAttribute('data-stage', 'campfire');
    expect(fire).toHaveAttribute('data-from', 'kindling');
    // The line keeps its place, empty until the growth lands.
    const line = screen.getByRole('status');
    expect(line).toBeEmptyDOMElement();
    act(() => vi.advanceTimersByTime(FIRE_GROW.delayMs + FIRE_GROW.ms - 10));
    expect(line).toBeEmptyDOMElement();
    expect(heard).toEqual([]);
    act(() => vi.advanceTimersByTime(10));
    expect(line).toHaveTextContent('A week in, your fire is a campfire now.');
    // Heard as it lands, once.
    expect(heard).toHaveLength(1);
    // The moment that is over in a second and a half on another day waits for the words.
    act(() => vi.advanceTimersByTime(FIRE_GREW_READ_MS - 10));
    expect(onDone).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(10));
    expect(onDone).toHaveBeenCalledTimes(1);
    stop();
  });

  it('says you lit your fire on the first day, grown from cold logs', () => {
    vi.useFakeTimers();
    inLanguage(<StreakFlame streak={{ ...week, current: 1 }} onDone={vi.fn()} />);
    expect(screen.getByTestId('fire')).toHaveAttribute('data-from', 'cold');
    act(() => vi.advanceTimersByTime(FIRE_GROW.delayMs + FIRE_GROW.ms));
    expect(screen.getByRole('status')).toHaveTextContent('You lit your fire!');
  });

  it('is still skipped by a click, Enter, Space or Escape on the day the fire grew', () => {
    const onDone = vi.fn();
    inLanguage(<StreakFlame streak={{ ...week, current: 30 }} onDone={onDone} />);
    fireEvent.click(screen.getByRole('heading', { name: '30-day streak' }));
    for (const key of ['Enter', ' ', 'Escape']) fireEvent.keyDown(window, { key });
    expect(onDone).toHaveBeenCalledTimes(4);
  });

  it('burns at the fire of today on any other day, growing from nothing and saying nothing more', () => {
    inLanguage(<StreakFlame streak={{ ...week, current: 12 }} onDone={vi.fn()} />);
    expect(screen.getByTestId('fire')).toHaveAttribute('data-stage', 'campfire');
    expect(screen.getByTestId('fire')).not.toHaveAttribute('data-from');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('lights where it is under Reduce Motion: the day cross-fades, the warm light fades in, and no ring or sparks fly', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener: () => undefined, removeEventListener: () => undefined }));
    const onDone = vi.fn();
    inLanguage(<StreakFlame streak={week} onDone={onDone} />);
    expect(document.querySelector('.roll')).toHaveClass('is-fading');
    expect(document.querySelector('.roll-column')).toHaveTextContent('34');
    expect(document.querySelector('.end-flame-flood')).toBeInTheDocument();
    expect(document.querySelector('.celebrate-ring')).toBeNull();
    expect(document.querySelector('.celebrate-fleck')).toBeNull();
    // And is still skipped by a click.
    fireEvent.click(screen.getByRole('heading', { name: '4-day streak' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
