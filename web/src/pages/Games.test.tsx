import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Games, featuredGame, type GameEntry } from './Games';
import { ringStampWidth } from '../games/ringRoom';
import { renderApp, jsonResponse } from '../test/utils';

const DAY = 86_400_000;

/**
 * Holds the featured game (shared `gameOfTheDay`) on a chosen day: with only the three originals playable, `place` picks
 * Peyvok, the rhymes or the typing race. Tests use the race unless they say otherwise, so the ring starts on its last
 * stamp.
 */
function onADayFeaturing(place: 0 | 1 | 2): void {
  const day = Math.floor(Date.UTC(2026, 10, 16) / DAY);
  vi.setSystemTime((day - (day % 3) + place) * DAY + DAY / 2);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  onADayFeaturing(2);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function signIn(): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/me'))
        return jsonResponse(200, { user: { id: 'me', username: 'ada', displayName: 'Ada', email: 'ada@example.com', emailVerified: true } });
      return jsonResponse(200, {});
    }),
  );
}

/** Somebody reading without an account: the server answers, and knows nobody. */
function visit(): void {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {})));
}

/**
 * Motion on: the ring's frames run only when a test steps them, and a press carries its pointer as a browser's does.
 * `waiting` counts the frames asked for and not yet run.
 */
function withMotion(): { frames: (most: number) => void; waiting: () => number } {
  vi.stubGlobal(
    'PointerEvent',
    class extends MouseEvent {
      readonly pointerId: number;
      readonly pointerType: string;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
        this.pointerType = init.pointerType ?? '';
      }
    },
  );
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  const queued = new Map<number, FrameRequestCallback>();
  let next = 0;
  let now = performance.now();
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    queued.set(++next, run);
    return next;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => queued.delete(id));
  const frames = (most: number): void =>
    act(() => {
      for (let i = 0; i < most && queued.size > 0; i++) {
        const due = [...queued.values()];
        queued.clear();
        now += 16;
        due.forEach((run) => run(now));
      }
    });
  return { frames, waiting: () => queued.size };
}

/** How far the drum is turned, in degrees, and one stamp's turn; today's game is the third stamp, half the drum's turn. */
function drumOf(): { turned: () => number; step: number } {
  const drum = document.querySelector<HTMLElement>('.gp-ring-drum')!;
  const turned = (): number => Number(/rotateY\((-?[\d.e-]+)deg\)/.exec(drum.style.transform)?.[1] ?? NaN);
  return { turned, step: -turned() / 2 };
}

/** The ring of stamps, and the stamp in front of it. */
const ringOf = (name = 'Games'): HTMLElement => screen.getByRole('group', { name });
const frontStamp = (): HTMLElement => document.querySelector<HTMLElement>('.gp-ring-card.is-front')!;

describe('Games hub', () => {
  it('puts every playable game on one ring, starting on today’s game, with one stamp shown at a time', async () => {
    signIn();
    renderApp(<Games />, ['/app/games']);
    expect(await screen.findByRole('heading', { name: 'Pêşbaziya Nivîsandinê', level: 3 })).toBeInTheDocument();
    // One stamp per game, not one per mode, and only the front one is shown to assistive technology.
    expect(document.querySelectorAll('.gp-ring-card')).toHaveLength(3);
    expect(screen.queryByRole('heading', { name: 'Peyvok' })).toBeNull();
    expect(screen.getByRole('group', { name: '3 of 3: Pêşbaziya Nivîsandinê' })).toBe(frontStamp());
    // Every game is in the row of covers under the ring, the one in front marked.
    const picks = within(ringOf()).getAllByRole('button', { name: /^\d of 3: / });
    expect(picks.map((b) => b.getAttribute('aria-label'))).toEqual(['1 of 3: Peyvok', '2 of 3: Peyvên Hevserwa', '3 of 3: Pêşbaziya Nivîsandinê']);
    expect(picks[2]).toHaveAttribute('aria-current', 'true');
    // Today’s game says so, once.
    expect(screen.getAllByText('Featured')).toHaveLength(1);
    // The ranked quiz is gone, stories have their own group, and a game against somebody is a way in, not a stamp.
    expect(screen.queryByText('Ranked Quiz')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Stories' })).toHaveAttribute('href', '/app/learn/stories');
    expect(document.body.textContent).not.toContain('Pêşbaziya Peyvan');
  });

  it('offers the front game’s ways under the ring, each named with the game', async () => {
    signIn();
    renderApp(<Games />, ['/app/games']);
    const play = await screen.findByRole('link', { name: 'Pêşbaziya Nivîsandinê, Play' });
    expect(play).toHaveAttribute('href', '/app/games/race');
    expect(play).toHaveClass('btn', 'btn-primary');
    // Nothing else on the page leads into a game.
    expect(document.querySelectorAll('a[href^="/app/games/"]')).toHaveLength(1);
  });

  it('turns to a game from the row of covers and offers its two ways: the app’s own button first, the quiet one second', async () => {
    signIn();
    renderApp(<Games />, ['/app/games']);
    await screen.findByRole('link', { name: 'Pêşbaziya Nivîsandinê, Play' });
    await userEvent.click(within(ringOf()).getByRole('button', { name: '1 of 3: Peyvok' }));
    expect(screen.getByRole('heading', { name: 'Peyvok', level: 3 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pêşbaziya Nivîsandinê' })).toBeNull();
    expect(within(ringOf()).getByRole('button', { name: '1 of 3: Peyvok' })).toHaveAttribute('aria-current', 'true');
    const solo = await screen.findByRole('link', { name: 'Peyvok, Solo' });
    const online = screen.getByRole('link', { name: 'Peyvok, Play online' });
    expect(solo).toHaveAttribute('href', '/app/games/peyvok');
    expect(solo).toHaveClass('btn-primary');
    expect(online).toHaveAttribute('href', '/app/games/peyvok-battle');
    expect(online).toHaveClass('btn-secondary');
    // It is not today’s game, so the word over the ring is put away, keeping its room.
    const today = document.querySelector('.gp-today');
    expect(today).toHaveClass('is-away');
    expect(today).toHaveAttribute('aria-hidden', 'true');
    // The change is said for whoever cannot see the ring turn.
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('1 of 3: Peyvok');
  });

  it('turns with the side arrows and the arrow keys, and stops at the ends of a short row', async () => {
    signIn();
    renderApp(<Games />, ['/app/games']);
    await screen.findByRole('link', { name: 'Pêşbaziya Nivîsandinê, Play' });
    await userEvent.click(screen.getByRole('button', { name: 'Previous game' }));
    expect(screen.getByRole('heading', { name: 'Peyvên Hevserwa', level: 3 })).toBeInTheDocument();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('heading', { name: 'Peyvok', level: 3 })).toBeInTheDocument();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('heading', { name: 'Peyvok', level: 3 })).toBeInTheDocument();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('heading', { name: 'Pêşbaziya Nivîsandinê', level: 3 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next game' }));
    expect(screen.getByRole('heading', { name: 'Pêşbaziya Nivîsandinê', level: 3 })).toBeInTheDocument();
  });

  it('turns the front stamp over to say what the game is, and back', async () => {
    signIn();
    renderApp(<Games />, ['/app/games']);
    const about = await screen.findByRole('button', { name: 'About Pêşbaziya Nivîsandinê' });
    expect(about).toHaveAttribute('aria-expanded', 'false');
    // What it is and who it is played with are on its back, read with the stamp whichever side is up.
    expect(within(frontStamp()).getByText('Type a Kurdish text as fast and as accurately as you can.')).toBeInTheDocument();
    expect(within(frontStamp()).getByText('On your own')).toBeInTheDocument();
    await userEvent.click(about);
    expect(about).toHaveAttribute('aria-expanded', 'true');
    expect(frontStamp()).toHaveClass('is-flipped');
    // Without motion it is over at once, and only its back is drawn.
    const hinge = frontStamp().querySelector<HTMLElement>('.gp-ring-flip')!;
    expect(hinge).toHaveAttribute('data-side', 'back');
    await userEvent.keyboard('{Escape}');
    expect(about).toHaveAttribute('aria-expanded', 'false');
    expect(hinge).toHaveAttribute('data-side', 'face');
    // Turning the ring turns it back first.
    await userEvent.click(about);
    await userEvent.click(within(ringOf()).getByRole('button', { name: '2 of 3: Peyvên Hevserwa' }));
    expect(document.querySelector('.gp-ring-card.is-flipped')).toBeNull();
  });

  it('settles a turning ring that a tap catches on the nearest stamp, and does not turn that stamp over', async () => {
    signIn();
    renderApp(<Games />, ['/app/games']);
    await screen.findByRole('link', { name: 'Pêşbaziya Nivîsandinê, Play' });
    const { frames, waiting } = withMotion();
    const { turned, step } = drumOf();

    fireEvent.click(screen.getByRole('button', { name: 'Previous game' }));
    frames(6);
    expect(Number.isInteger(Math.round((turned() / step) * 1e6) / 1e6)).toBe(false);
    const stage = document.querySelector<HTMLElement>('.gp-ring-stage')!;
    fireEvent.pointerDown(stage, { pointerId: 1, pointerType: 'touch', button: 0, clientX: 100 });
    fireEvent.pointerUp(stage, { pointerId: 1, pointerType: 'touch', button: 0, clientX: 100 });
    fireEvent.click(within(frontStamp()).getByRole('button', { name: /^About / }));
    expect(document.querySelector('.gp-ring-card.is-flipped')).toBeNull();
    frames(500);
    expect(waiting()).toBe(0);
    expect(Math.abs(turned() / step - Math.round(turned() / step))).toBeLessThan(1e-6);
  });

  it('turns the front stamp over at a tap the moment the ring looks still, while its spring still has a hair to run', async () => {
    signIn();
    renderApp(<Games />, ['/app/games']);
    await screen.findByRole('link', { name: 'Pêşbaziya Nivîsandinê, Play' });
    const { frames, waiting } = withMotion();
    const { turned, step } = drumOf();
    const fromStamp = (): number => Math.abs(turned() / step - Math.round(turned() / step));

    fireEvent.click(screen.getByRole('button', { name: 'Previous game' }));
    frames(2);
    while (waiting() > 0 && fromStamp() > 0.005) frames(1);
    expect(waiting()).toBeGreaterThan(0);
    const stage = document.querySelector<HTMLElement>('.gp-ring-stage')!;
    fireEvent.pointerDown(stage, { pointerId: 1, pointerType: 'touch', button: 0, clientX: 100 });
    fireEvent.pointerUp(stage, { pointerId: 1, pointerType: 'touch', button: 0, clientX: 100 });
    fireEvent.click(within(frontStamp()).getByRole('button', { name: 'About Peyvên Hevserwa' }));
    expect(frontStamp()).toHaveClass('is-flipped');
    expect(fromStamp()).toBeLessThan(1e-6);

    // The stamp turns at once and shows one side at a time, the back only once it is past edge on.
    const hinge = frontStamp().querySelector<HTMLElement>('.gp-ring-flip')!;
    const over = (): number => Number(/rotateY\((-?[\d.e-]+)deg\)/.exec(hinge.style.transform)?.[1] ?? 0);
    frames(2);
    expect(over()).toBeGreaterThan(0);
    expect(over()).toBeLessThan(90);
    expect(hinge.dataset.side).toBe('face');
    let peak = 0;
    for (let i = 0; i < 200 && waiting() > 0; i++) {
      frames(1);
      peak = Math.max(peak, over());
      if (over() > 90) expect(hinge.dataset.side).toBe('back');
    }
    // It lands without swinging past, which would show the face again.
    expect(peak).toBeLessThanOrEqual(180);
    expect(over()).toBe(180);
    expect(hinge.dataset.side).toBe('back');
  });

  it('has no filter to work: a handful of games is read faster than a control that sorts them', async () => {
    signIn();
    renderApp(<Games />, ['/app/games']);
    await screen.findByRole('link', { name: 'Pêşbaziya Nivîsandinê, Play' });
    expect(screen.queryByRole('button', { name: 'With friends' })).toBeNull();
  });

  it('says nothing about signing in to somebody who is signed in', async () => {
    signIn();
    renderApp(<Games />, ['/app/games']);
    await screen.findByRole('link', { name: 'Pêşbaziya Nivîsandinê, Play' });
    expect(screen.queryByText('Sign in to play')).toBeNull();
    expect(screen.queryByRole('link', { name: /Sign in to play/ })).toBeNull();
  });

  // Every game needs an account, so a visitor’s button under the ring leads to signing in, and nothing leads into a game.
  it('offers a signed-out visitor no game it cannot start', async () => {
    visit();
    renderApp(<Games />, ['/app/games']);
    const way = await screen.findByRole('link', { name: 'Sign in to play' });
    expect(way).toHaveAttribute('href', '/login');
    expect(way).toHaveClass('btn-primary');
    await userEvent.click(within(ringOf()).getByRole('button', { name: '1 of 3: Peyvok' }));
    expect(screen.getAllByRole('link', { name: 'Sign in to play' })).toHaveLength(1);
    expect(document.querySelectorAll('a[href^="/app/games/"]')).toHaveLength(0);
    // Knowing what is here once you sign up is the reason to sign up: the stamps still say what each game is.
    expect(within(frontStamp()).getByText('Guess the Kurdish word in six tries, on your own or racing a friend.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create your account' })).toHaveAttribute('href', '/register');
  });

  it('sends a visitor who signs in from the ring back to the games', async () => {
    visit();
    function SigningIn(): React.JSX.Element {
      const from = (useLocation().state as { from?: string } | null)?.from;
      return <output>{from}</output>;
    }
    renderApp(
      <Routes>
        <Route path="/app/games" element={<Games />} />
        <Route path="/login" element={<SigningIn />} />
      </Routes>,
      ['/app/games'],
    );
    await userEvent.click(await screen.findByRole('link', { name: 'Sign in to play' }));
    expect(await screen.findByRole('status')).toHaveTextContent('/app/games');
  });

  // The catalogue holds keys built once at load, so the whole page is checked in a non-default language.
  it('names the games in the chosen language', async () => {
    localStorage.setItem('hevalo_locale', 'de');
    visit();
    renderApp(<Games />, ['/app/games']);
    expect(await screen.findByRole('heading', { name: 'Lernen', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Spiele' })).toHaveAttribute('aria-current', 'page');
    // A game keeps its Kurmancî name in every language, and says what it means in the reader’s under it.
    expect(within(frontStamp()).getByText('Tipprennen')).toBeInTheDocument();
    expect(screen.getByText('Empfohlen')).toBeInTheDocument();
    expect(within(frontStamp()).getByText('Tippe einen kurdischen Text so schnell und genau, wie du kannst.')).toBeInTheDocument();
    await userEvent.click(within(ringOf('Spiele')).getByRole('button', { name: /^2 .+: Peyvên Hevserwa$/ }));
    expect(within(frontStamp()).getByText('Reimwörter')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zum Spielen anmelden' })).toBeInTheDocument();
  });

  it('translates the ways in too', async () => {
    localStorage.setItem('hevalo_locale', 'tr');
    signIn();
    renderApp(<Games />, ['/app/games']);
    expect(await screen.findByText('Öne çıkan')).toBeInTheDocument();
    expect(within(frontStamp()).getByText('Yazma yarışı')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Pêşbaziya Nivîsandinê, Oyna' })).toHaveAttribute('href', '/app/games/race');
    await userEvent.click(within(ringOf('Oyunlar')).getByRole('button', { name: /^1 .+: Peyvok$/ }));
    expect(screen.getByRole('link', { name: 'Peyvok, Tek başına' })).toHaveAttribute('href', '/app/games/peyvok');
    expect(screen.getByRole('link', { name: 'Peyvok, Çevrimiçi oyna' })).toHaveAttribute('href', '/app/games/peyvok-battle');
  });
});

describe('the game put forward', () => {
  const game = (id: GameEntry['id'], ready: boolean): GameEntry => ({ id, nameKey: 'games.title', lineKey: 'games.title', bodyKey: 'games.title', ways: [], company: ['solo'], ready });

  it('is one that can be played, a different one each day and the same one all day', () => {
    const games = [game('peyvok', true), game('last-letter', false), game('rhyme', true), game('race', true)];
    const picks = [0, 1, 2, 3].map((day) => featuredGame(games, day * DAY)!.id);
    expect(picks).toEqual(['peyvok', 'rhyme', 'race', 'peyvok']);
    expect(featuredGame(games, DAY + 1)!.id).toBe(featuredGame(games, 2 * DAY - 1)!.id);
  });

  it('is nothing while nothing can be played', () => {
    expect(featuredGame([game('last-letter', false)], 0)).toBeNull();
    expect(featuredGame([], 0)).toBeNull();
  });
});

describe('the front stamp’s width', () => {
  it('is the phone app’s on a phone and a little wider on a wide page', () => {
    // A page 390 across and one 320 across, less their gutters; a desk’s page beside its rail, and the whole column.
    expect(ringStampWidth(358)).toBe(228);
    expect(ringStampWidth(288)).toBe(224);
    expect(ringStampWidth(844)).toBe(253);
    expect(ringStampWidth(1072)).toBe(272);
  });

  it('leaves room either side for its neighbours, however little room there is', () => {
    for (let room = 240; room <= 1400; room += 7) {
      const width = ringStampWidth(room);
      expect(width).toBeLessThanOrEqual(272);
      expect(width).toBeLessThanOrEqual(room - 64);
    }
    for (const room of [0, 1, 60, 239]) expect(ringStampWidth(room)).toBe(ringStampWidth(240));
    expect(ringStampWidth(240)).toBeGreaterThan(0);
  });
});
