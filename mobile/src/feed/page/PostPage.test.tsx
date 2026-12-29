// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('expo-audio', () => import('../../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../../recording/testing/fakeMic'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../../reports/testing/netinfo'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { DEFAULT_PAPER, PAPER_H, PAPER_W, mentionInk, type LetterDecor, type LetterPaper } from '@kurda/shared';
import { AccessibilityInfo } from 'react-native';
import { StackActions, navigation } from '../../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { NO_ENGAGEMENT } from '../types';
import { renderWithProviders } from '../../reports/testing/harness';
import { mic } from '../../recording/testing/fakeMic';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { doubleTap } from '../../testing/finger';
import { laidOut } from '../../testing/layout';
import { fadeOut } from '../../testing/sheets';
import { choosePetal, openMore, petals, withWheel } from '../../testing/wheel';
import { resetWheel } from '../../theme/Wheel';
import { written } from '../testing/home';
import { inkOver } from '../PaperPage';
import { PageComments } from './PageComments';
import { PostPage, type PagePost } from './PostPage';

patchReactNativeWeb({ reduceMotion: true });
const signedIn = testAuth.user;
beforeEach(() => {
  // The browser says a screen reader is always on.
  vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  navigation.navigate.mockReset();
  testAuth.user = { ...signedIn, id: 'me' };
});
afterEach(() => {
  cleanup();
  testAuth.user = signedIn;
  localStorage.clear();
  resetWheel();
  mic.reset();
  vi.restoreAllMocks();
});

const page = (over: Partial<PagePost> = {}): PagePost => {
  const item = written('p1', over);
  return { ...item, words: { text: item.excerpt ?? null, goesOn: false }, ...over };
};
const picture = { url: 'https://cdn.test/1.webp', alt: null, width: 1080, height: 1350 };

function open(item: PagePost, routes: Parameters<typeof fakeClient>[0] = {}) {
  const client = fakeClient(routes);
  testAuth.client = client;
  const talk = vi.fn();
  renderWithProviders(withWheel(<PostPage item={item} width={390} height={800} room={{ top: 100, bottom: 90 }} onComments={talk} />));
  return { client, talk };
}
const keys = () => within(screen.getByTestId('page-rail')).getAllByRole('button').map((b) => b.getAttribute('data-testid'));

/** A colour as the browser reports it back. */
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;

describe('a post that mentions people', () => {
  const called = { excerpt: 'Spas @berfin!', mentions: [{ name: 'berfin', userId: 'u5' }, { name: 'rojda', userId: 'me' }] };

  it('opens them from their name on the paper, in the paper’s own green', () => {
    open(page(called));
    const name = screen.getByRole('link', { name: '@berfin' });
    expect(getComputedStyle(name).color).toBe(rgb(mentionInk(DEFAULT_PAPER).color));
    fireEvent.click(name);
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u5' });
  });

  it('says the words of a typewriter’s paper as they were written, however they are inked, with the names still in their green', () => {
    const typed = { ...DEFAULT_PAPER, font: 'typewriter' as const };
    open(page({ ...called, excerpt: 'Spas ji bo her tiştî, @berfin!', decor: { paper: typed, strokes: [], notes: [] } }));
    const words = screen.getByLabelText(/^Spas ji bo her tiştî, .*@berfin.*!$/);
    // Drawn from the letters' other casts, so only the label can be read.
    expect(words.textContent).not.toContain('Spas ji bo her tiştî');
    expect(getComputedStyle(screen.getByRole('link', { name: '@berfin' })).color).toBe(rgb(mentionInk(typed).color));
  });

  it('opens them from the words over a picture', () => {
    open(page({ ...called, images: [picture], imageUrl: picture.url }));
    fireEvent.click(within(screen.getByTestId('page-caption')).getByRole('link', { name: '@berfin' }));
    expect(navigation.navigate).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u5' });
  });
});

describe('a post with a voice', () => {
  const voice = { url: 'https://cdn.test/a.m4a', ms: 74_000, bars: '0123456789'.repeat(4) };

  it('has it over its writer’s name, to listen to without opening the comments', () => {
    const { talk } = open(page({ voice }));
    expect(screen.getByTestId('page-body').getAttribute('aria-label')).toBe('Post — rojda. Words p1. Voice, 1:14');
    const listen = screen.getByRole('button', { name: 'Listen to the voice, 1:14' });
    expect(listen.compareDocumentPosition(screen.getByTestId('post-author')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(listen);
    expect(screen.getByRole('button', { name: 'Pause the voice' })).toBeTruthy();
    expect(talk).not.toHaveBeenCalled();
  });

  it('of friends who made it together shows them over the names, once', () => {
    const [a, b] = [{ id: 'a', username: 'rojda', displayName: 'Rojda', avatarUrl: null }, { id: 'b', username: 'zelal', displayName: 'Zelal', avatarUrl: null }];
    const said = ['a', 'b'].map((by, i) => ({ ...voice, url: `https://cdn.test/made-${by}.m4a`, ms: [74_000, 9000][i]!, by }));
    open(page({ author: a, makers: [b], voices: said }));
    expect(screen.getByRole('button', { name: 'Listen to Rojda, 1:14' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Listen to Zelal, 0:09' })).toBeTruthy();
    expect(screen.queryByTestId('maker-faces')).toBeNull();
    expect(screen.getByTestId('page-body').getAttribute('aria-label')).toContain('Voice, 1:23');
    cleanup();
    open(page({ author: a, makers: [b], voices: said, excerpt: null }));
    expect(screen.getByTestId('voice-name').textContent).toBe('Rojda');
  });

  it('and nothing else is its writer’s picture large on the paper, named as a voice', () => {
    open(page({ excerpt: null, voice }));
    expect(screen.getByTestId('page-body').getAttribute('aria-label')).toBe('Voice — rojda. Voice, 1:14');
    expect(screen.getAllByTestId('voice')).toHaveLength(1);
    expect(within(screen.getByTestId('voice-play')).getByTestId('voice-speaking')).toBeTruthy();
    expect(Number.parseFloat(screen.getByTestId('voice-play').style.width)).toBeGreaterThan(140);
  });

  it('stands under a pattern woven across its paper’s head', () => {
    const top = (style: LetterPaper['style']): number => {
      open(page({ excerpt: null, voice, decor: { paper: { ...DEFAULT_PAPER, style }, strokes: [], notes: [] } }));
      const at = Number.parseFloat(getComputedStyle(screen.getByTestId('voice').parentElement!).top);
      cleanup();
      return at;
    };
    expect(top('kilim')).toBeGreaterThan(top('lined'));
  });

  it('says to its writer that a person has yet to listen to it', () => {
    open(page({ voice: { ...voice, url: null }, review: 'held' }));
    expect(screen.getByTestId('post-held').textContent).toContain('Only you can hear this until one of us has listened to it.');
  });
});

describe('a post as a page', () => {
  it('has its tags over the byline, each a way to the others like it', () => {
    open(page({ tags: ['newroz', 'poem'] }));
    expect(within(screen.getByTestId('page-tags')).getAllByRole('link').map((tag) => tag.getAttribute('aria-label'))).toEqual(['Newroz', 'Poems']);
    fireEvent.click(screen.getByTestId('post-tag-poem'));
    expect(navigation.dispatch).toHaveBeenLastCalledWith(StackActions.popTo('Tabs', { screen: 'Home', params: { tag: 'poem' } }));
    cleanup();
    open(page());
    expect(screen.queryByTestId('page-tags')).toBeNull();
  });

  it('says its words and who wrote them, with what is done most at the side', async () => {
    const { talk } = open(page({ commentCount: 1240, engagement: { ...NO_ENGAGEMENT, reacted: { count: 3, latest: [{ reaction: '👍', face: null, faceId: null }] } } }));
    expect(screen.getByTestId('page-body').getAttribute('aria-label')).toBe('Post — rojda. Words p1');
    expect(keys()).toEqual(['page-react', 'page-comment', 'page-share', 'page-menu']);
    expect(screen.getByTestId('page-react').getAttribute('aria-label')).toBe('React');
    expect(screen.getByTestId('page-comment').getAttribute('aria-label')).toBe('1,240 comments');
    expect(screen.getByTestId('page-comment').textContent).toBe('1.2K');
    // Everybody else's reactions stand by the author, who and how many.
    expect(screen.getByTestId('post-reacted').getAttribute('aria-label')).toBe('Reactions (3)');
    expect(screen.queryByTestId('page-more')).toBeNull();
    fireEvent.click(screen.getByTestId('page-comment'));
    expect(talk).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }));
    fireEvent.click(screen.getByTestId('post-author'));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u1' });
  });

  it('sets the Hevalo+ seal after a member’s name, and on nobody else’s', () => {
    const author = { id: 'u1', username: 'rojda', displayName: null, avatarUrl: null };
    open(page({ author: { ...author, member: true } }));
    expect(within(screen.getByTestId('post-author')).getByLabelText('Hevalo+ member').previousElementSibling?.textContent).toBe('rojda');
    cleanup();
    open(page({ author }));
    expect(screen.queryByLabelText('Hevalo+ member')).toBeNull();
  });

  it('has the rest in the round menu its ⋯ opens, for whoever does not hold a finger down', async () => {
    const { client } = open(page(), { 'POST /posts/library/p1/bookmark': ok({ on: true, engagement: { ...NO_ENGAGEMENT, bookmarked: true } }) });
    await openMore();
    expect(petals()).toEqual(['react', 'comment', 'share', 'repost', 'gift', 'more', 'turned-down', 'save']);
    choosePetal('save');
    await waitFor(() => expect(client.calls.map((call) => call.path)).toContain('/posts/library/p1/bookmark'));
    expect(keys()).toEqual(['page-react', 'page-comment', 'page-share', 'page-menu']);
  });

  it('says over it which friends passed it on, the latest first, whose profile that opens', () => {
    const who = (name: string) => ({ id: `id-${name}`, username: name.toLowerCase(), displayName: name, avatarUrl: null });
    const said = (names: string[], count: number) => {
      open(page({ repostedBy: { people: names.map(who), count } }));
      const text = screen.getByTestId('post-reposted-by').getAttribute('aria-label');
      if (count < 4) cleanup();
      return text;
    };
    expect(said(['Zelal'], 1)).toBe('Zelal reposted');
    expect(said(['Zelal', 'Baran'], 2)).toBe('Reposts: Zelal and Baran');
    expect(said(['Zelal', 'Baran', 'Narin'], 4)).toBe('Reposts: Zelal and 3 more');
    fireEvent.click(screen.getByTestId('post-reposted-by'));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'id-Zelal' });
  });

  it('is reacted to by two taps, once, and a second pair takes nothing back', async () => {
    const { client } = open(page(), { 'PUT /posts/library/p1/reaction': ok({ reaction: '😍', reactionFace: null, checking: false, kept: null, engagement: { ...NO_ENGAGEMENT, reaction: '😍' } }) });
    await doubleTap(screen.getByTestId('page-body'));
    await waitFor(() => expect(screen.getByTestId('page-react').getAttribute('aria-label')).toBe('Your reaction 😍'));
    await doubleTap(screen.getByTestId('page-body'));
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/posts/library/p1/reaction').map((c) => c.body)).toEqual([{ emoji: '😍' }]));
  });

  it('gives slow fingers time for the second tap', async () => {
    const { client } = open(page(), { 'PUT /posts/library/p1/reaction': ok({ reaction: '😍', reactionFace: null, checking: false, kept: null, engagement: { ...NO_ENGAGEMENT, reaction: '😍' } }) });
    await doubleTap(screen.getByTestId('page-body'), undefined, 330);
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/posts/library/p1/reaction')).toHaveLength(1));
  });

  it('offers the rest when the server sent only the opening, and when the words do not all fit', () => {
    open(page({ words: { text: 'Carekê hebû', goesOn: true } }));
    fireEvent.click(screen.getByTestId('page-more'));
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: 'p1' });
    cleanup();
    open(page({ words: { text: 'Li gundekî biçûk zarokek hebû û wî ji çîrokan hez dikir. '.repeat(12), goesOn: false } }));
    expect(screen.getByTestId('page-more')).toBeTruthy();
  });

  it('sets the words of a post with pictures as a caption that opens the post', () => {
    open(page({ imageUrl: picture.url, images: [picture], title: 'Li mal' }));
    const caption = screen.getByTestId('page-caption');
    expect(caption.textContent).toBe('Li mal. Words p1');
    fireEvent.click(caption);
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: 'p1' });
  });

  it('is a page of the paper its writer chose, and the sheet itself once something is drawn on it', () => {
    const decor: LetterDecor = { paper: { ...DEFAULT_PAPER, style: 'grid', tone: 'rose' }, strokes: [], notes: [] };
    open(page({ decor }));
    expect(screen.queryByTestId('page-paper')).toBeNull();
    expect(document.querySelector('[data-xml], [data-markup]')).toBeTruthy();
    cleanup();
    open(page({ decor: { ...decor, notes: [{ text: 'Ha!', x: 400, y: 500, size: 'm', color: 'sea', turn: 3 }] } }));
    expect(screen.getByTestId('page-paper-words').textContent).toBe('Words p1');
    expect(screen.getByText('Ha!')).toBeTruthy();
  });

  it('shows a drawing that goes down its sheet whole, and one at its head on as much paper as it takes', () => {
    const tall = (down: number): number => {
      open(page({ decor: { paper: DEFAULT_PAPER, strokes: [{ tool: 'pen', color: 'navy', width: 6, points: [200, 300, 700, down] }], notes: [] } }));
      laidOut(screen.getByTestId('page-paper'), { width: 200 });
      expect(screen.queryByTestId('page-more')).toBeNull();
      const { height } = screen.getByTestId('page-paper').style;
      cleanup();
      return Math.round((parseFloat(height) / 200) * PAPER_W);
    };
    expect(tall(1400)).toBe(PAPER_H);
    expect(tall(600)).toBeLessThan(700);
  });

  it('lets a poll be answered on its page', () => {
    const poll = { choices: [{ text: 'Çay', votes: null }, { text: 'Qehwe', votes: null }], voters: 2, endsAt: new Date(Date.now() + 3_600_000).toISOString(), ended: false, mine: null, canVote: true };
    const paper = { ...DEFAULT_PAPER, tone: 'forest' as const };
    open(page({ poll, decor: { paper, strokes: [], notes: [] } }));
    expect(screen.getByText('Words p1')).toBeTruthy();
    const tea = screen.getByRole('button', { name: 'Vote for Çay' });
    // Outside the page’s body, which a screen reader hears as one thing, and in the ink of the page.
    expect(screen.getByTestId('page-body').contains(tea)).toBe(false);
    expect(getComputedStyle(screen.getByText('Çay')).color).toBe(rgb(inkOver(paper)));
    expect(screen.queryByTestId('page-more')).toBeNull();
  });

  it('leads on to a poll that is too tall for the phone, with a line of every choice', () => {
    const choices = Array.from({ length: 4 }, (_, i) => ({ text: `${i + 1} Bi dayik û bavê re li gund, li ber êgir`.slice(0, 40), votes: null }));
    const poll = { choices, voters: 2, endsAt: new Date(Date.now() + 3_600_000).toISOString(), ended: false, mine: null, canVote: true };
    const item = page({ poll, title: 'Pirsek dirêj ji bo hemû hevalan', excerpt: 'Peyv '.repeat(40).trim() });
    testAuth.client = fakeClient({});
    renderWithProviders(<PostPage item={item} width={320} height={520} room={{ top: 100, bottom: 90 }} onComments={vi.fn()} />);
    expect(screen.getByTestId('page-more')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Vote for / })).toHaveLength(4);
  });

  it('says that a post waits for its check, and leads nowhere for an author who is gone', () => {
    open(page({ review: 'held', author: { id: 'u1', username: 'rojda', displayName: null, avatarUrl: null, unavailable: true } } as Partial<PagePost>));
    expect(screen.getByTestId('post-held')).toBeTruthy();
    expect(screen.getByTestId('post-author').textContent).not.toContain('rojda');
    fireEvent.click(screen.getByTestId('post-author'));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});

describe('a text written over several pages', () => {
  const long = 'Li gundekî biçûk zarokek hebû û wî ji çîrokan hez dikir. ';
  const of = (first: string, ...more: string[]) => ({ words: { text: first, goesOn: false, more: more.map((text) => ({ text, goesOn: false })) } });
  const sizeOf = (text: string): number => {
    let el: HTMLElement | null = screen.getByText(text);
    while (el && !el.style.fontSize) el = el.parentElement;
    return parseFloat(el!.style.fontSize);
  };
  /** Slides to page `to`, the first being 0; pages are drawn as they come near. */
  const slideTo = (to: number): void => {
    const list = screen.getByTestId('page-leaves');
    for (const [side, value] of [['clientWidth', 390], ['offsetWidth', 390], ['scrollWidth', 3900]] as const) Object.defineProperty(list, side, { configurable: true, value });
    list.scrollLeft = to * 390;
    fireEvent.scroll(list);
  };

  it('has a dot for each page, and is read out whole', async () => {
    open(page({ title: 'Çîrok', ...of('Yek', 'Du', 'Sê') }));
    expect(screen.getByTestId('page-leaves-dots').children).toHaveLength(3);
    expect(screen.getByText('Çîrok')).toBeTruthy();
    expect(screen.getByTestId('page-body').getAttribute('aria-label')).toMatch(/Çîrok\. Yek.*Du.*Sê/s);
    slideTo(1);
    expect(await screen.findByText('Du')).toBeTruthy();
    expect(screen.queryByTestId('page-more')).toBeNull();
    cleanup();
    open(page());
    expect(screen.queryByTestId('page-leaves')).toBeNull();
  });

  it('is read out by its writer’s voice while its pages are turned', async () => {
    open(page({ ...of('Yek', 'Du', 'Sê'), voice: { url: 'https://cdn.test/story.m4a', ms: 74_000, bars: '' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Listen to the voice, 1:14' }));
    for (const [to, words] of [[1, 'Du'], [2, 'Sê'], [0, 'Yek']] as const) {
      slideTo(to);
      expect(await screen.findByText(words)).toBeTruthy();
      expect(mic.players[0]!.status.playing).toBe(true);
      expect(mic.players[0]!.asked.filter((asked) => asked !== 'play' && !asked.startsWith('load'))).toEqual([]);
    }
  });

  it('is written in one size on every page, but for a page of only a few words', async () => {
    const [short, filled] = [long.repeat(2).trim(), long.repeat(9).trim()];
    open(page(of(short, filled, 'Dawî')));
    const size = sizeOf(short);
    slideTo(1);
    await screen.findByText(filled);
    expect(sizeOf(filled)).toBe(size);
    slideTo(2);
    await screen.findByText('Dawî');
    expect(sizeOf('Dawî')).toBeGreaterThan(size);
  });

  it('shows a page that was drawn on as its sheet, and the others as pages of the paper', async () => {
    const note = { text: 'Ha!', x: 400, y: 500, size: 'm' as const, color: 'sea' as const, turn: 3 };
    open(page({ ...of('Yek', 'Du'), decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], pages: [{ strokes: [], notes: [note] }] } }));
    expect(screen.getByText('Yek')).toBeTruthy();
    expect(screen.queryByTestId('page-paper-words')).toBeNull();
    slideTo(1);
    expect((await screen.findByTestId('page-paper-words')).textContent).toBe('Du');
    expect(screen.getByText('Ha!')).toBeTruthy();
    // Slid away from again, it goes quietly.
    slideTo(0);
    cleanup();
  });

  it('shows a post made together as its whole sheets, each photo a print on the paper, with everybody’s names', async () => {
    const print = { picture: 0, x: 400, y: 420, size: 520, turn: -4 };
    const zelal = { id: 'u2', username: 'zelal', displayName: 'Zelal', avatarUrl: null };
    open(page({ excerpt: null, images: [picture], makers: [zelal], decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], photos: [print] } }));
    expect(screen.getByTestId('paper-print')).toBeTruthy();
    expect(screen.queryByTestId('page-picture')).toBeNull();
    expect(screen.getByTestId('maker-faces')).toBeTruthy();
    expect(screen.getByText('rojda and Zelal')).toBeTruthy();
    fireEvent.click(screen.getByTestId('post-makers'));
    expect(await screen.findByTestId('makers-sheet')).toBeTruthy();
  });

  it('leads on to the whole post when any of its pages is cut', () => {
    open(page(of('Yek', long.repeat(30))));
    fireEvent.click(screen.getByTestId('page-more'));
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: 'p1' });
  });

  it('shows a page of words, one with a photo under its own words and one that asks the poll, in turn', async () => {
    const poll = { choices: [{ text: 'Çay', votes: null }, { text: 'Qehwe', votes: null }], voters: 2, endsAt: new Date(Date.now() + 3_600_000).toISOString(), ended: false, mine: null, canVote: true };
    const sheet = { strokes: [], notes: [] };
    open(page({ ...of('Yek', 'Pira me', 'Kîjan?'), pages: 3, excerpt: 'Yek', images: [picture], imageUrl: picture.url, poll, decor: { paper: DEFAULT_PAPER, ...sheet, pages: [{ ...sheet, picture: 0 }, { ...sheet, poll: true }] } }));
    expect(screen.getByTestId('page-leaves-dots').children).toHaveLength(3);
    expect(screen.getByText('Yek')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Vote for Çay' })).toBeNull();
    slideTo(1);
    expect(await screen.findByText('Pira me')).toBeTruthy();
    slideTo(2);
    expect(await screen.findByText('Kîjan?')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Vote for Çay' })).toBeTruthy();
  });

  it('opens on the page that was being read', async () => {
    open(page(of('Yek', 'Du', long.repeat(30))));
    slideTo(1);
    expect(await screen.findByText('Du')).toBeTruthy();
    fireEvent.click(screen.getByTestId('page-more'));
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: 'p1', page: 1 });
  });
});

describe('a post with two sides', () => {
  const sided = (front: 'picture' | 'words', over: Partial<PagePost> = {}): PagePost =>
    page({ imageUrl: picture.url, images: [picture], decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], sides: { front } }, ...over });
  const opened = (item: PagePost, turned = false) => {
    const onTurned = vi.fn();
    testAuth.client = fakeClient({});
    renderWithProviders(<PostPage item={item} width={390} height={800} room={{ top: 100, bottom: 90 }} turned={turned} onTurned={onTurned} onComments={vi.fn()} />);
    return onTurned;
  };

  it('trades them for whoever taps the small one, and tells Home which stands large', async () => {
    const onTurned = opened(sided('picture'));
    // Its words are on the other side, so they are not said again under the picture.
    expect(screen.queryByTestId('page-caption')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Swap the photo and the words' }));
    await waitFor(() => expect(onTurned).toHaveBeenLastCalledWith('library:p1', true));
    cleanup();
    // Come back to, it stands as it was left, and turns back.
    const back = opened(sided('picture'), true);
    fireEvent.click(screen.getByTestId('post-swap'));
    await waitFor(() => expect(back).toHaveBeenLastCalledWith('library:p1', false));
  });

  it('still answers two taps, and offers the rest of words too long for their side', async () => {
    opened(sided('words', { words: { text: 'Li gundekî biçûk zarokek hebû û wî ji çîrokan hez dikir. '.repeat(14), goesOn: false } }));
    expect(screen.getByTestId('page-more')).toBeTruthy();
    expect(screen.getByTestId('page-body')).toBeTruthy();
  });

  it('is an ordinary post again without its picture or its words', () => {
    opened(sided('words', { images: [], imageUrl: null }));
    expect(screen.queryByTestId('post-swap')).toBeNull();
    cleanup();
    opened(sided('words', { excerpt: null, words: { text: null, goesOn: false } }));
    expect(screen.queryByTestId('post-swap')).toBeNull();
  });
});

describe('a post’s comments over its page', () => {
  const THREAD = 'GET /library/posts/p1/comments?sort=newest';
  const now = '2026-10-19T10:00:00Z';
  const comment = { id: 'c1', postId: 'p1', authorId: 'u2', authorRole: 'user', author: { id: 'u2', username: 'azad', avatarUrl: null }, parentCommentId: null, depth: 0, body: 'Pir xweş e', status: 'visible', replyCount: 0, createdAt: now, updatedAt: now };

  function talk(item: PagePost, routes: Parameters<typeof fakeClient>[0]) {
    const client = fakeClient(routes);
    testAuth.client = client;
    const changed = vi.fn();
    const closed = vi.fn();
    renderWithProviders(<PageComments item={item} onChanged={changed} onClose={closed} />);
    return { client, changed, closed };
  }

  it('shows them, takes one more, and gives the page its new count as it closes', async () => {
    const { client, changed, closed } = talk(page({ commentCount: 1 }), {
      [THREAD]: ok({ comments: [comment] }),
      'POST /library/posts/p1/comments': ok({ ...comment, id: 'c2', authorId: 'me', author: undefined, body: 'Spas!' }),
    });
    expect(await screen.findByText('Pir xweş e')).toBeTruthy();
    // The microphone stands where Send will be, until there is something to send.
    expect(screen.getByRole('button', { name: 'Record a voice note' })).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Add a comment…'), { target: { value: 'Spas!' } });
    expect(screen.queryByRole('button', { name: 'Record a voice note' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST')).toBe(true));
    expect(await screen.findByText('Spas!')).toBeTruthy();
    fireEvent.click(within(screen.getByTestId('page-comments')).getByRole('button', { name: 'Close' }));
    await waitFor(() => fadeOut('page-comments'));
    await waitFor(() => expect(closed).toHaveBeenCalled());
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', commentCount: 2 }));
  });

  it('has a gift for the writer beside the box, and none on a post of one’s own', async () => {
    const { client } = talk(page(), { [THREAD]: ok({ comments: [] }), 'GET /gifts/catalog?post=library%3Ap1': ok({ items: [], balance: { zer: 0 }, freeGifts: 0, hold: null }) });
    fireEvent.click(await screen.findByTestId('comment-gift'));
    await waitFor(() => expect(client.calls.some((c) => c.path === '/gifts/catalog?post=library%3Ap1')).toBe(true));
    expect(await screen.findByTestId('gift-hello')).toBeTruthy();
    cleanup();
    talk(page({ author: { id: 'me', username: 'rojda', displayName: null, avatarUrl: null } }), { [THREAD]: ok({ comments: [] }) });
    await screen.findByPlaceholderText('Add a comment…');
    expect(screen.queryByTestId('comment-gift')).toBeNull();
  });

  it('gives a refused comment back to the box', async () => {
    talk(page(), { [THREAD]: ok({ comments: [] }), 'POST /library/posts/p1/comments': fail({ status: 422, message: 'refused' }) });
    const box = (await screen.findByPlaceholderText('Add a comment…')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Ev dê neçe' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    await waitFor(() => expect((screen.getByPlaceholderText('Add a comment…') as HTMLTextAreaElement).value).toBe('Ev dê neçe'));
  });

  it('says who may answer instead of a box where the reader may not', async () => {
    talk(page({ canReply: false, replyRule: 'friends' } as Partial<PagePost>), { [THREAD]: ok({ comments: [] }) });
    await screen.findByTestId('page-comments');
    expect(screen.queryByPlaceholderText('Add a comment…')).toBeNull();
  });
});
