/**
 * Hevalo+ given as a gift on the website: its own row first in the gift sheet, given from the bag to one friend in a
 * chat, a known adult with none told it is bought in the phone app and anyone else told nothing about buying; its
 * refusals in plain words; the gold unwrap ending at the person's own name; and its picture and length in the chat and
 * in the notification list.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { useState } from 'react';
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BagEntry, GiftCard, PlusGiftOffer, PlusMembershipView } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { GiftPicker } from './GiftPicker';
import { GiftMoment, type GiftActions } from './GiftMoment';
import { GiftBubble } from './GiftBubble';
import { NotePicture } from '../notifications/NotificationList';

// Where the phone app is listed: an address for each store, as once the listings are live.
vi.mock('../lib/appStores', () => ({ APP_STORE_LINKS: { ios: 'https://apps.example/hevalo', android: 'https://play.example/hevalo' } }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

const CAY = { sku: 'gift-cay', name: 'Çay', category: 'gift', assetUrl: '/cosmetics/gifts/made-01-cay.png', price: 1, tier: 'common' as const, alreadyOwnedBy: [], freeGiftEligible: true };
const MONTH_IN_BAG: BagEntry = { sku: 'plus-gift-month', name: 'Hevalo+ · Mehek', assetUrl: '/cosmetics/gifts/made-35-plus-month.png', count: 1 };
const rojda = { userId: 'u-rojda', name: 'Rojda', avatarUrl: null };
const dm = { kind: 'dm' as const, userId: 'u-rojda' };

interface Call {
  url: string;
  method: string;
  body: Record<string, unknown> | null;
}

/** The gift sheet's server: the shelf with a Hevalo+ offer as asked, and each send answered in turn. */
function stub(opts: { plus?: PlusGiftOffer; nudges?: boolean; sends?: Array<[number, unknown]> }): Call[] {
  const calls: Call[] = [];
  const answers = opts.sends ?? [[200, { batchId: 'b1', sent: ['u-rojda'], skipped: [], balance: { zer: 100 }, freeGifts: 0, message: null, bag: [] }]];
  let n = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(init.body as string) : null });
      if (url.includes('/gifts/catalog')) {
        return jsonResponse(200, {
          items: [CAY],
          bag: [],
          balance: { zer: 100 },
          freeGifts: 0,
          hold: null,
          limits: { maxPrice: null, left: null, confirmFrom: 2_000 },
          dayLeft: [],
          nudges: opts.nudges ?? true,
          ...(opts.plus ? { plus: opts.plus } : {}),
        });
      }
      if (url.endsWith('/gifts')) {
        const [status, answer] = answers[Math.min(n++, answers.length - 1)]!;
        return jsonResponse(status, answer);
      }
      return jsonResponse(200, {});
    }),
  );
  return calls;
}

const offer = (over: Partial<PlusGiftOffer> = {}): PlusGiftOffer => ({ bag: [MONTH_IN_BAG], hold: null, fits: ['month', 'year'], leftToday: 5, ...over });
const plusRow = async (): Promise<HTMLElement> => (await screen.findByRole('heading', { name: 'Hevalo+' })).closest('section') as HTMLElement;
const sends = (calls: Call[]) => calls.filter((c) => c.url.endsWith('/gifts') && c.method === 'POST');

describe('Hevalo+ in the gift sheet', () => {
  it('stands first, in a row of its own, with what is in the bag and, for a known adult, the rest from the app', async () => {
    stub({ plus: offer() });
    renderApp(<GiftPicker open onClose={() => {}} chat={dm} people={[rojda]} onSent={() => {}} />);
    const row = await plusRow();
    const sections = [...document.querySelectorAll('.gift-shelf-section')];
    expect(sections[0]).toBe(row);
    const month = within(row).getByRole('button', { name: /Hevalo\+ · Mehek/ });
    expect(month).toHaveTextContent('Hevalo+ for a month');
    expect(month).toHaveTextContent('1 in your bag');
    const year = within(row).getByRole('button', { name: /Hevalo\+ · Salek/ });
    expect(year).toHaveTextContent('From the Hevalo app');
    // no price anywhere on it: it was bought in the store, or will be
    expect(row.textContent).not.toMatch(/€|Zêr/);
  });

  it('is chosen like a bag gift, says how long and when it starts, and goes from the bag to the one friend in this chat', async () => {
    const calls = stub({ plus: offer() });
    const onSent = vi.fn();
    renderApp(<GiftPicker open onClose={() => {}} chat={dm} people={[rojda]} onSent={onSent} />);
    await userEvent.click(within(await plusRow()).getByRole('button', { name: /Hevalo\+ · Mehek/ }));
    expect(screen.getByText('One month of Hevalo+. It starts now, or when their current plan ends.')).toBeInTheDocument();
    // one at a time: no count to choose, and nothing to pay
    expect(screen.queryByRole('group', { name: 'How many' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Send Hevalo+ for a month' }));
    const [send] = sends(calls);
    expect(send!.body).toMatchObject({ sku: 'plus-gift-month', fromBag: true, toUserIds: ['u-rojda'], chat: dm });
    expect(send!.body).not.toHaveProperty('expectedPrice');
    expect(send!.body).not.toHaveProperty('quantity');
    expect(onSent).toHaveBeenCalledWith(expect.objectContaining({ plus: 'month', sent: ['u-rojda'] }));
  });

  it('opens the sheet on where Hevalo+ gifts are bought when a known adult has none, and sends nothing', async () => {
    const calls = stub({ plus: offer({ bag: [] }) });
    renderApp(<GiftPicker open onClose={() => {}} chat={dm} people={[rojda]} onSent={() => {}} />);
    await userEvent.click(within(await plusRow()).getByRole('button', { name: /Hevalo\+ · Salek/ }));
    expect(screen.getByText('One year of Hevalo+. It starts now, or when their current plan ends.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send Hevalo+ for a year' }));
    const app = await screen.findByRole('dialog', { name: 'Hevalo+ gifts come from the app' });
    expect(app).toHaveTextContent('Buy Hevalo+ for a friend in the Hevalo app on your phone.');
    expect(within(app).getByRole('link', { name: 'Download for iOS' })).toHaveAttribute('href', 'https://apps.example/hevalo');
    expect(within(app).getByRole('link', { name: 'Download for Android' })).toHaveAttribute('href', 'https://play.example/hevalo');
    expect(sends(calls)).toHaveLength(0);
    // closing it keeps the choice behind it
    expect(within(app).getAllByRole('button')).toHaveLength(1);
    await userEvent.click(within(app).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Send Hevalo+ for a year' })).toBeInTheDocument();
  });

  it('shows anyone not known to be an adult only what is in their bag, and nothing that suggests buying', async () => {
    stub({ nudges: false });
    const { unmount } = renderApp(<GiftPicker open onClose={() => {}} chat={dm} people={[rojda]} onSent={() => {}} />);
    expect(await screen.findByText('Çay')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Hevalo+' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/Hevalo app|Download for/);
    unmount();
    // a gift already in their bag is theirs to give, with no word of the app for the length they do not hold
    stub({ nudges: false, plus: offer() });
    renderApp(<GiftPicker open onClose={() => {}} chat={dm} people={[rojda]} onSent={() => {}} />);
    const row = await plusRow();
    expect(within(row).getAllByRole('button')).toHaveLength(1);
    expect(row.textContent).not.toMatch(/Hevalo app/);
  });

  it('says calmly why none can go here before anything is chosen, never saying how old a friend is', async () => {
    stub({ plus: offer({ hold: 'not_allowed', fits: [] }) });
    renderApp(<GiftPicker open onClose={() => {}} chat={dm} people={[rojda]} onSent={() => {}} />);
    const row = await plusRow();
    expect(row).toHaveTextContent('Hevalo+ can’t be given to Rojda. Other gifts can.');
    expect(row.textContent).not.toMatch(/18|age|old|child|young|parent/i);
    // only what is in the bag shows, resting; no word of buying one that could not go
    const tiles = within(row).getAllByRole('button');
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toBeDisabled();
  });

  it.each([
    ['one_person', 'Hevalo+ goes to one friend at a time, in a chat.'],
    ['full', 'Rojda already has as much Hevalo+ waiting as anyone can be given.'],
    ['day_limit', 'That’s all the Hevalo+ you can give today. You can give more tomorrow.'],
  ] as const)('holds it for %s with its own line', async (hold, line) => {
    stub({ plus: offer({ hold, fits: [] }) });
    renderApp(<GiftPicker open onClose={() => {}} chat={dm} people={[rojda]} onSent={() => {}} />);
    expect(await plusRow()).toHaveTextContent(line);
  });

  it('rests a year that would take their gifted time too far, while a month still fits', async () => {
    stub({ plus: offer({ bag: [MONTH_IN_BAG, { ...MONTH_IN_BAG, sku: 'plus-gift-year', name: 'Hevalo+ · Salek' }], fits: ['month'] }) });
    renderApp(<GiftPicker open onClose={() => {}} chat={dm} people={[rojda]} onSent={() => {}} />);
    const row = await plusRow();
    const year = within(row).getByRole('button', { name: /Hevalo\+ · Salek/ });
    expect(year).toBeDisabled();
    expect(year).toHaveTextContent('Only a month fits for now');
    expect(within(row).getByRole('button', { name: /Hevalo\+ · Mehek/ })).toBeEnabled();
  });

  it('is never offered on a post', async () => {
    stub({ plus: offer({ hold: 'one_person', fits: [] }) });
    renderApp(<GiftPicker open onClose={() => {}} post={{ type: 'library', id: 'p1' }} people={[rojda]} onSent={() => {}} />);
    expect(await screen.findByText('Çay')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Hevalo+' })).toBeNull();
  });

  it.each([
    [403, 'PLUS_GIFT_NOT_ALLOWED', {}, 'Hevalo+ can’t be given to Rojda. It’s still in your bag.'],
    [429, 'PLUS_GIFT_DAY_LIMIT', { max: 5 }, 'You can give 5 Hevalo+ gifts a day. Yours stays in your bag for tomorrow.'],
    [409, 'PLUS_GIFT_FULL', { maxDays: 730 }, 'Rojda already has as much Hevalo+ waiting as anyone can be given. Yours is still in your bag.'],
    [409, 'PLUS_GIFT_FROM_BAG', {}, 'There’s no Hevalo+ gift of this length in your bag now.'],
    [409, 'BAG_EMPTY', {}, 'There’s no Hevalo+ gift of this length in your bag now.'],
  ])('says a %i %s refusal in plain words that blame nobody, and reads the shelf again', async (status, code, details, words) => {
    const calls = stub({ plus: offer(), sends: [[status, { code, message: 'refused', details }]] });
    renderApp(<GiftPicker open onClose={() => {}} chat={dm} people={[rojda]} onSent={() => {}} />);
    await userEvent.click(within(await plusRow()).getByRole('button', { name: /Hevalo\+ · Mehek/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Send Hevalo+ for a month' }));
    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(words).not.toMatch(/18|age|old|child|parent|you can’t|your fault/i);
    expect(calls.filter((c) => c.url.includes('/gifts/catalog')).length).toBeGreaterThanOrEqual(2);
    // the choice and its words stay by the send button
  });
});

// ─────────────────────────────────────────────────────────────── receiving it

const azad = { userId: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null };
const plusCard = (over: Partial<GiftCard> = {}): GiftCard => ({
  batchId: 'b9',
  sku: 'plus-gift-year',
  name: 'Hevalo+ · Salek',
  category: 'plus_gift',
  assetUrl: '/cosmetics/gifts/made-36-plus-year.png',
  tier: 'legendary',
  recipients: [{ name: 'rojda', avatarUrl: null, isMe: true, opened: false }],
  from: azad,
  myGiftId: 'g9',
  myOpened: false,
  equippable: null,
  plus: 'year',
  ...over,
});

/** The recipient, Rojda, signed in, with her Hevalo+ saying where the gift stands. */
function signedIn(state: 'running' | 'waiting' | 'banked'): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  const plus: PlusMembershipView = {
    member: true,
    until: '2027-12-01T00:00:00.000Z',
    via: state === 'banked' ? 'store' : 'gift',
    subscription: null,
    gifts: {
      bankedDays: state === 'banked' ? 365 : 0,
      runningUntil: state === 'banked' ? null : '2027-12-01T00:00:00.000Z',
      gifts: [
        {
          giftId: 'g9',
          gift: 'year',
          days: 365,
          from: azad,
          givenAt: '2026-12-01T00:00:00.000Z',
          state,
          startsAt: state === 'banked' ? null : state === 'waiting' ? '2027-01-10T00:00:00.000Z' : '2026-12-01T00:00:00.000Z',
          endsAt: state === 'banked' ? null : '2027-12-01T00:00:00.000Z',
          daysLeft: 365,
        },
      ],
    },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'rojda', displayName: 'Rojda', knownAdult: true } });
      if (url.endsWith('/me/plus')) return jsonResponse(200, plus);
      return jsonResponse(200, {});
    }),
  );
}

const actions = (): GiftActions & { thank: ReturnType<typeof vi.fn> } => ({
  open: async () => plusCard({ myOpened: true }),
  thank: vi.fn(async () => null),
  wear: async () => null,
  sendBack: () => undefined,
});

describe('Hevalo+ unwrapped', () => {
  function Stage({ acts }: { acts: GiftActions }): React.JSX.Element {
    const [revealed, setRevealed] = useState(false);
    return <GiftMoment card={plusCard()} from="Azad" revealed={revealed} actions={acts} onSkip={() => setRevealed(true)} onClose={() => undefined} />;
  }

  it('opens the gold card in place of a box, and ends with the seal by the person’s own name, how long, when it starts and Say thanks', async () => {
    signedIn('banked');
    const acts = actions();
    renderApp(<Stage acts={acts} />);
    const moment = screen.getByRole('dialog', { name: 'A gift from Azad' });
    expect(moment.querySelector('.plus-unwrap')).not.toBeNull();
    expect(moment.querySelector('.gift-box')).toBeNull();
    expect(moment.querySelectorAll('.plus-unwrap-part')).toHaveLength(8);
    fireEvent.click(within(moment).getByRole('button', { name: 'Skip' }));
    const name = moment.querySelector('.plus-unwrap-name') as HTMLElement;
    expect(await within(name).findByText('Rojda')).toBeInTheDocument();
    expect(within(name).getByRole('img', { name: 'Hevalo+ member' })).toBeInTheDocument();
    expect(within(moment).getByText('Hevalo+ for a year')).toBeInTheDocument();
    // banked while her own plan renews
    expect(await within(moment).findByText('It starts when your own plan stops renewing.')).toBeInTheDocument();
    expect(within(moment).getByRole('status')).toHaveTextContent('You got Hevalo+ for a year from Azad.');
    // thanks, and nothing to wear or send back
    expect(within(moment).queryByRole('button', { name: 'Wear it' })).toBeNull();
    expect(within(moment).queryByRole('button', { name: 'Send one back' })).toBeNull();
    await userEvent.click(within(moment).getByRole('button', { name: 'Say thanks' }));
    expect(acts.thank).toHaveBeenCalledTimes(1);
  });

  it('says until when it runs, or from when it starts, from her own Hevalo+', async () => {
    signedIn('running');
    const { unmount } = renderApp(<GiftMoment card={plusCard()} from="Azad" revealed actions={actions()} onSkip={() => undefined} onClose={() => undefined} />);
    expect(await screen.findByText(/^It’s yours now, until .*2027\.$/)).toBeInTheDocument();
    unmount();
    signedIn('waiting');
    renderApp(<GiftMoment card={plusCard()} from="Azad" revealed actions={actions()} onSkip={() => undefined} onClose={() => undefined} />);
    expect(await screen.findByText(/^It starts on .*2027, when your current membership ends\.$/)).toBeInTheDocument();
  });

  it('shows only the landed seal and the words under Reduce Motion', async () => {
    signedIn('running');
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }));
    renderApp(<GiftMoment card={plusCard()} from="Azad" revealed actions={actions()} onSkip={() => undefined} onClose={() => undefined} />);
    const moment = screen.getByRole('dialog', { name: 'A gift from Azad' });
    expect(moment.querySelectorAll('.plus-unwrap-part')).toHaveLength(0);
    expect(within(moment).getByRole('img', { name: 'Hevalo+ member' })).toBeInTheDocument();
    expect(moment.querySelector('.gift-light')).toHaveClass('is-still');
  });
});

describe('Hevalo+ in the chat and the notifications', () => {
  it('shows its picture and how long it is in the bubble, to the friend before it is opened and to the sender', async () => {
    signedIn('running');
    const { unmount } = renderApp(<GiftBubble card={plusCard()} mine={false} senderName="Azad" actions={actions()} />);
    const bubble = screen.getByRole('button', { name: 'Open the gift from Azad' });
    expect(bubble).toHaveTextContent('Hevalo+ for a year');
    expect(bubble).toHaveTextContent('Gift from Azad');
    expect(bubble.querySelector('img')?.getAttribute('src')).toBe('/cosmetics/gifts/made-36-plus-year.png');
    expect(bubble.querySelector('.gift-box')).toBeNull();
    // opening it plays the gold unwrap
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(bubble);
    expect(document.querySelector('.gift-moment .plus-unwrap')).not.toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(screen.getByRole('button', { name: 'Say thanks' })).toBeInTheDocument();
    vi.useRealTimers();
    unmount();
    renderApp(<GiftBubble card={plusCard({ myGiftId: null, recipients: [{ name: 'rojda', avatarUrl: null, isMe: false, opened: true }] })} mine senderName="" actions={actions()} />);
    expect(screen.getByText('You sent Hevalo+ for a year')).toBeInTheDocument();
    expect(screen.getByText('Opened')).toBeInTheDocument();
  });

  it('draws Hevalo+ at the end of its notification, and leaves any other gift wrapped', () => {
    const { unmount } = renderApp(<NotePicture picture={{ kind: 'gift', plus: 'month' }} />);
    expect(document.querySelector('.note-picture-art svg title')?.textContent).toBe('');
    expect(document.querySelector('.note-picture .gift-box')).toBeNull();
    unmount();
    renderApp(<NotePicture picture={{ kind: 'gift' }} />);
    expect(document.querySelector('.note-picture .gift-box')).not.toBeNull();
  });
});
