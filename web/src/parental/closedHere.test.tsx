import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { HereView, SocialRuleState } from '@kurda/shared';
import { renderApp, jsonResponse } from '../test/utils';
import { Messages } from '../pages/Messages';
import { LettersPage } from '../letters/LettersPage';
import { Civak } from '../pages/Civak';
import { Search } from '../pages/Search';
import { en } from '../i18n/en';
import { SupervisionProvider } from './Supervision';
import { AppGate } from '../components/AppGate';
import { describeError } from '../lib/api';
import { englishOnly as t } from '../i18n/I18nProvider';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const ALL = ['chat', 'letters', 'posts', 'games', 'friends'] as SocialRuleState['closes'];
const TURKEY: SocialRuleState = { country: 'TR', subdivision: null, opensAt: 15, closes: ALL, parentOpens: false, feedEnds: false };
const KOREA: SocialRuleState = { country: 'KR', subdivision: null, opensAt: 14, closes: ALL, parentOpens: true, feedEnds: false };
const AUSTRALIA: SocialRuleState = { country: 'AU', subdivision: null, opensAt: 16, closes: ['letters'], parentOpens: false, feedEnds: true };
const TENNESSEE: SocialRuleState = { country: 'US', subdivision: 'US-TN', opensAt: null, closes: ALL, parentOpens: false, feedEnds: false };

const here = (social: SocialRuleState | null): HereView => ({
  country: social?.country ?? null,
  subdivision: social?.subdivision ?? null,
  signupAge: 13,
  childProfileUntil: 13,
  social,
});
/** Where the app runs in these tests, so the edge's own address reads like the API's. */
const SITE = 'https://hevalo.app';

/** Signed in as a teen using Hevalo from a country with a rule, answering `routes` by path and the rest with nothing. */
function teenIn(social: SocialRuleState | null, routes: Record<string, (url: URL) => Response> = {}): ReturnType<typeof vi.fn> {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
  const fetchMock = vi.fn(async (url: string) => {
    const at = new URL(url, SITE);
    if (routes[at.pathname]) return routes[at.pathname]!(at);
    if (at.pathname === '/me') return jsonResponse(200, { user: { id: 't', email: 't@b.c', username: 'roj', displayName: null, emailVerified: true, here: here(social) } });
    return jsonResponse(200, {});
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const asked = (fetchMock: ReturnType<typeof vi.fn>, prefix: string): number =>
  fetchMock.mock.calls.filter(([url]) => new URL(String(url), SITE).pathname.startsWith(prefix)).length;
const sentence = (key: 'here.closed' | 'here.closedParent', age: number): string => en[key].replace('{age}', String(age));

describe('a part of Hevalo the law keeps from a teen’s age where they are', () => {
  it('says Messages opens at 15 in Turkey, without reading a conversation or offering a parent', async () => {
    const fetchMock = teenIn(TURKEY);
    renderApp(<AppGate><Messages /></AppGate>, ['/app/messages']);
    expect(await screen.findByText(sentence('here.closed', 15))).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: en['here.connectParent'] })).not.toBeInTheDocument();
    expect(screen.queryByText(en['parental.off'])).not.toBeInTheDocument();
    expect(asked(fetchMock, '/chat')).toBe(0);
  });

  it('offers to connect a parent where a parent’s consent opens it', async () => {
    const fetchMock = teenIn(KOREA);
    renderApp(<AppGate><LettersPage /></AppGate>, ['/app/letters']);
    expect(await screen.findByText(sentence('here.closedParent', 14))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: en['here.connectParent'] })).toHaveAttribute('href', '/app/settings/parental');
    expect(asked(fetchMock, '/letters')).toBe(0);
  });

  it('keeps the Home wall unread and says why, with learning above it', async () => {
    const fetchMock = teenIn(TURKEY);
    renderApp(<AppGate><Civak /></AppGate>, ['/app/civak']);
    expect(await screen.findByText(sentence('here.closed', 15))).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: en['civak.title'], level: 1 })).toBeInTheDocument();
    expect(asked(fetchMock, '/feed')).toBe(0);
  });

  it('gives Australia’s under-16s a wall that reads newest first and ends, with no order to choose', async () => {
    const feeds: string[] = [];
    teenIn(AUSTRALIA, {
      '/feed': (url) => {
        feeds.push(url.search);
        return jsonResponse(200, { items: [], next: null });
      },
    });
    renderApp(<AppGate><Civak /></AppGate>, ['/app/civak?sort=foryou']);
    await waitFor(() => expect(feeds.length).toBeGreaterThan(0));
    expect(feeds.every((q) => q.includes('sort=newest'))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: en['feed.sortFilter.button'] }));
    expect(await screen.findByText(en['civak.filter.title'])).toBeInTheDocument();
    expect(screen.queryByText(en['feed.sort.title'])).not.toBeInTheDocument();
  });

  it('keeps people search unasked where finding people is closed', async () => {
    const fetchMock = teenIn(TURKEY);
    renderApp(<AppGate><Search /></AppGate>, ['/app/search?q=dilan']);
    expect(await screen.findByText(sentence('here.closed', 15))).toBeInTheDocument();
    expect(asked(fetchMock, '/users/search')).toBe(0);
  });

  it('closes Messages for an adult in a learning-only state, with no age and no parent to offer', async () => {
    const fetchMock = teenIn(TENNESSEE, { '/place': () => jsonResponse(200, { subdivision: 'US-TN' }) });
    renderApp(<AppGate><Messages /></AppGate>, ['/app/messages']);
    expect(await screen.findByText(en['here.learningOnly'])).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: en['here.connectParent'] })).not.toBeInTheDocument();
    expect(asked(fetchMock, '/chat')).toBe(0);
    // the state the edge names is the one the account has, so nothing is reported
    expect(asked(fetchMock, '/me/place')).toBe(0);
  });

  it('tells the server the state the website’s edge names, and closes what its rule closes', async () => {
    const placed: unknown[] = [];
    teenIn(null, {
      '/me': () => jsonResponse(200, { user: { id: 't', email: 't@b.c', username: 'roj', displayName: null, emailVerified: true, here: { ...here(null), country: 'US' } } }),
      '/place': () => jsonResponse(200, { subdivision: 'US-TN' }),
      '/me/place': () => {
        placed.push('US-TN');
        return jsonResponse(200, { user: { id: 't', email: 't@b.c', username: 'roj', displayName: null, emailVerified: true, here: here(TENNESSEE) } });
      },
    });
    renderApp(<AppGate><Messages /></AppGate>, ['/app/messages']);
    expect(await screen.findByText(en['here.learningOnly'])).toBeInTheDocument();
    expect(placed).toHaveLength(1);
  });

  it('reads the account again when a write meets a rule the app had not heard of', async () => {
    let reads = 0;
    const fetchMock = teenIn(null, {
      '/me': () => {
        reads += 1;
        return jsonResponse(200, { user: { id: 't', email: 't@b.c', username: 'roj', displayName: null, emailVerified: true, here: here(reads > 1 ? TURKEY : null) } });
      },
      '/chat/conversations': () => jsonResponse(403, { code: 'CLOSED_HERE', message: 'closed here', details: { control: 'chat', country: 'TR', opensAt: 15, parentOpens: false } }),
    });
    renderApp(
      <AppGate>
        <SupervisionProvider>
          <Messages />
        </SupervisionProvider>
      </AppGate>,
      ['/app/messages'],
    );
    expect(await screen.findByText(sentence('here.closed', 15))).toBeInTheDocument();
    expect(asked(fetchMock, '/me')).toBeGreaterThan(1);
  });
});

describe('the words for a country’s refusal', () => {
  it('names the age a closed part opens at', () => {
    const error = { kind: 'client' as const, code: 'CLOSED_HERE', message: 'closed', status: 403, details: { control: 'posts', country: 'KR', opensAt: 14, parentOpens: true } };
    expect(describeError(error, t)).toBe(sentence('here.closedParent', 14));
    expect(describeError({ ...error, details: undefined }, t)).toBe(en['here.closedSoon']);
  });

  it('says a learning-only state closes the part with no age to wait for', () => {
    const details = { control: 'chat', country: 'US', subdivision: 'US-GA', opensAt: null, parentOpens: false };
    const error = { kind: 'client' as const, code: 'CLOSED_HERE', message: 'closed', status: 403, details };
    expect(describeError(error, t)).toBe(en['here.learningOnly']);
  });

  it('names a country’s sign-up age, and the plain one stays as it was', () => {
    const korea = { kind: 'client' as const, code: 'UNDER_MINIMUM_AGE', message: 'too young', status: 403, details: { minimumAge: 14, country: 'KR' } };
    expect(describeError(korea, t)).toBe(en['age.here.refusedParent'].replace('{age}', '14'));
    expect(describeError({ ...korea, details: { minimumAge: 13, country: null } }, t)).toBe(en['error.code.underMinimumAge']);
  });
});
