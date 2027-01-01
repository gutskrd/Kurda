// @vitest-environment jsdom
import { useImperativeHandle, type Ref } from 'react';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookBack, BookChapter, BookContents } from '@kurda/shared';
import type { DeviceStore } from '../keyboard/deviceStore';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

const player = vi.hoisted(() => ({ playing: null as string | null, play: vi.fn(), stop: vi.fn(), tell: () => undefined as void }));
vi.mock('../alphabet/useClipPlayer', async () => {
  const { useReducer } = await import('react');
  return {
    useClipPlayer: () => {
      const [, again] = useReducer((n: number) => n + 1, 0);
      player.tell = again;
      return { supported: true, play: player.play, stop: player.stop, isPlaying: (src: string | null) => src !== null && player.playing === src, clockFor: () => null };
    },
  };
});
interface TurnerProps {
  items: ReadonlyArray<ReadonlyArray<{ id: string }>>;
  page: (item: never) => React.JSX.Element;
  index: number;
  onPage: (page: number) => void;
  ref?: Ref<{ toPage: (to: number, animated: boolean) => void }>;
}
// The page in front alone, turned at once.
vi.mock('../theme/PageTurner', () => ({
  PageTurner: ({ items, page, index, onPage, ref }: TurnerProps) => {
    useImperativeHandle(ref, () => ({ toPage: (to) => to !== index && onPage(to) }));
    return <View testID="book-pages">{page(items[index] as never)}</View>;
  },
}));

const { renderWithProviders } = await import('../reports/testing/harness');
const { patchReactNativeWeb } = await import('../reports/testing/rnWebPatches');
const { fail, fakeClient, ok, testAuth } = await import('../reports/testing/auth');
const { navigation } = await import('../play/testing/navigation');
const { accountChanged } = await import('../auth/accountReset');
const { CheckoutContextProvider } = await import('../checkout/CheckoutProvider');
const { CLOSED } = await import('../checkout/checkout');
const { forgetHeights } = await import('./measured');
const { BookChapterScreen } = await import('./BookChapterScreen');
const { BookRow } = await import('./BookRow');
const { BookScreen } = await import('./BookScreen');
const { keepPlace, placeIn } = await import('./place');
const { en } = await import('../i18n/catalogues/en');

patchReactNativeWeb({ reduceMotion: true });

const CONTENTS: BookContents = { open: true, chapters: [{ number: 1, titleKu: 'Silav', title: 'Hello' }, { number: 2, titleKu: 'Malbat', title: 'Family' }] };
const hamo = { name: 'Hamo', character: 'hamo', learner: false };
const you = { name: '', character: null, learner: true };
const CHAPTER: BookChapter = {
  lang: 'en',
  number: 1,
  titleKu: 'Silav',
  title: 'Hello',
  opening: 'Hevalo brings you to a blue gate.',
  parts: [
    {
      titleKu: 'Silav!',
      title: 'Hello!',
      grammarMd: 'Kurdish is read as it is written.',
      lessons: [
        {
          key: 'u01s1l1',
          titleKu: 'Silav!',
          title: 'Hello!',
          telling: 'An apple at the gate.',
          words: [{ ku: 'silav', meaning: 'hello', picture: null, audio: 'silav.m4a' }, { ku: 'sêv', meaning: 'apple', picture: null }],
          lines: [],
          talk: {
            title: null,
            lines: [
              { ku: 'Tu çawa yî?', meaning: 'How are you?', speaker: hamo, audio: 'a.m4a' },
              { ku: 'Ez baş im.', meaning: 'I’m well.', speaker: you, audio: 'b.m4a' },
            ],
          },
        },
      ],
    },
  ],
  tale: { title: 'Mala Hamo', slug: 'road-01-mala-hamo', paragraphs: [{ ku: 'Navê min Hamo ye.', meaning: 'My name is Hamo.' }], words: [] },
};
const BACK: BookBack = { lang: 'en', months: [{ ku: 'Çile', meaning: 'January' }], numbers: [{ n: 1, ku: 'yek' }], littleWords: [{ ku: 'û', meaning: 'and' }] };

const books = (contents: BookContents = CONTENTS) =>
  fakeClient({ 'GET /books/road': ok(contents), 'GET /books/road/1': ok(structuredClone(CHAPTER)), 'GET /books/road/back': ok(structuredClone(BACK)) });

const layout = (el: Element, height: number): void =>
  (el as unknown as { __reactLayoutHandler?: (e: unknown) => void }).__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width: 345, height } } });

/** Lays the chapter out as a phone would: a page's room, and every piece `each` high. */
async function laidOut(each: number, room: number): Promise<void> {
  const galley = await screen.findByTestId('book-galley');
  act(() => {
    layout(screen.getByTestId('book-room'), room + 8);
    for (const piece of [...galley.children]) layout(piece, each);
  });
  await screen.findByTestId('book-pages');
}
const page = () => within(screen.getByTestId('book-pages'));
/** What stands on the first page. */
const pieces = (): Element[] => [...(screen.getByTestId('book-pages').querySelector('[data-testid=book-words]')?.children ?? [])];
const next = () => fireEvent.click(screen.getByTestId('book-next'));
const sound = (src: string | null): void =>
  act(() => {
    player.playing = src;
    player.tell();
  });

const firstClient = testAuth.client;
beforeEach(() => {
  testAuth.client = books();
  testAuth.user.knownAdult = true;
  localStorage.clear();
  forgetHeights();
});
afterEach(() => {
  cleanup();
  act(() => accountChanged());
  vi.clearAllMocks();
  player.playing = null;
  testAuth.client = firstClient;
  testAuth.user.knownAdult = undefined;
});

/** The page as somebody sees it whom Hevalo+ can be sold to. */
const inShop = (ui: React.JSX.Element): React.JSX.Element => {
  const none = () => undefined;
  const state = { ...CLOSED, availability: 'open' as const, platform: 'apple' as const };
  return (
    <CheckoutContextProvider value={{ state, buy: none, restore: none, manage: none, redeemCode: none, retry: none, wake: none, dismiss: none, refreshMembership: none, giftsTold: none } as never}>{ui}</CheckoutContextProvider>
  );
};

describe('the book’s cover and contents', () => {
  it('open every chapter for a member, and say whose book it is', async () => {
    renderWithProviders(<BookScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('book-row-2'));
    expect(navigation.navigate).toHaveBeenCalledWith('BookChapter', { chapter: 2 });
    fireEvent.click(screen.getByTestId('book-read'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('BookChapter', { chapter: 1 });
    expect(screen.getByText(en['book.maker'])).toBeTruthy();
    expect(screen.getByLabelText(`${en['book.blurb']} ${en['book.maker']}`)).toBeTruthy();
  });

  it('say in the middle of the page that it is still being written, while no chapter is online', async () => {
    testAuth.client = books({ ...CONTENTS, chapters: [] });
    renderWithProviders(<BookScreen onExit={() => undefined} />);
    expect(await screen.findByText(en['book.empty'])).toBeTruthy();
    expect(screen.getByText(en['empty.hen'])).toBeTruthy();
    expect(screen.queryByTestId('book-read')).toBeNull();
  });

  it('lead everyone else to Hevalo+, whichever chapter they tap', async () => {
    testAuth.client = books({ ...CONTENTS, open: false });
    renderWithProviders(inShop(<BookScreen onExit={() => undefined} />));
    const row = await screen.findByTestId('book-row-1');
    expect(row.getAttribute('aria-label')).toBe(`Silav. Chapter 1: Hello. ${en['book.members']}`);
    fireEvent.click(row);
    expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'book' });
    expect(screen.getByTestId('book-plus')).toBeTruthy();
    expect(screen.queryByTestId('book-read')).toBeNull();
  });

  it('only say whom it is for where nothing may be sold', async () => {
    testAuth.client = books({ ...CONTENTS, open: false });
    renderWithProviders(<BookScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('book-row-1'));
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(screen.queryByTestId('book-plus')).toBeNull();
    expect(screen.getByText(en['book.members'])).toBeTruthy();
  });
});

describe('the book among the stories', () => {
  it('leads to it, and stays away from whoever it is neither open nor offered to', async () => {
    const shown = renderWithProviders(<BookRow />);
    fireEvent.click(await screen.findByTestId('book-card'));
    expect(navigation.navigate).toHaveBeenCalledWith('Book');
    shown.unmount();
    act(() => accountChanged());
    const client = books({ ...CONTENTS, open: false });
    testAuth.client = client;
    renderWithProviders(<BookRow />);
    await waitFor(() => expect(client.calls.length).toBe(1));
    await act(async () => undefined);
    expect(screen.queryByTestId('book-card')).toBeNull();
  });
});

describe('a chapter', () => {
  it('stands on pages, a heading with what it heads, and remembers where the reader stopped', async () => {
    const read = renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    await laidOut(50, 200);
    expect(page().getByText('Hevalo brings you to a blue gate.')).toBeTruthy();
    expect(page().queryByText('An apple at the gate.')).toBeNull();
    // Each on paper of its own, which is what turns.
    expect((screen.getByTestId('book-pages').firstElementChild as HTMLElement).style.backgroundColor).toBe('rgb(27, 24, 19)');
    next();
    expect(page().getByText('An apple at the gate.')).toBeTruthy();
    expect(page().getByText('silav')).toBeTruthy();
    read.unmount();
    // Opened again, it is not measured again.
    renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    const room = await screen.findByTestId('book-room');
    expect(screen.queryByTestId('book-galley')).toBeNull();
    act(() => layout(room, 208));
    expect(page().getByText('An apple at the gate.')).toBeTruthy();
  });

  /** The chapter measured, and the app closed and started again since. */
  async function readEarlier(): Promise<void> {
    const read = renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    await laidOut(50, 200);
    await waitFor(() => expect(localStorage.getItem('hevalo_book_heights_v1')).not.toBeNull());
    read.unmount();
    act(() => accountChanged());
    forgetHeights();
    testAuth.client = books();
  }

  it('stands at once on another day too, measured by what this phone kept', async () => {
    await readEarlier();
    renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    const room = await screen.findByTestId('book-room');
    act(() => layout(room, 208));
    expect(page().getByText('Hevalo brings you to a blue gate.')).toBeTruthy();
    expect(screen.queryByTestId('book-galley')).toBeNull();
    // As high as it was told: nothing is measured again.
    act(() => layout(pieces()[0]!, 50));
    expect(screen.queryByTestId('book-galley')).toBeNull();
  });

  it('is measured again where its letters stand higher than on that day', async () => {
    await readEarlier();
    renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    const room = await screen.findByTestId('book-room');
    act(() => layout(room, 208));
    act(() => layout(pieces()[0]!, 90));
    await laidOut(90, 200);
    act(() => layout(pieces()[0]!, 90));
    expect(screen.queryByTestId('book-galley')).toBeNull();
  });

  it('is measured by its words, with room for its drawings and none of them drawn', async () => {
    renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    const galley = within(await screen.findByTestId('book-galley'));
    expect(galley.getByText('Tu çawa yî?')).toBeTruthy();
    expect(galley.queryByTestId('face-hamo')).toBeNull();
    // The marks on its two buttons are all that is left.
    expect(screen.getByTestId('book-galley').querySelectorAll('svg')).toHaveLength(2);
    await laidOut(10, 2000);
    expect(page().getAllByTestId('face-hamo').length).toBeGreaterThan(0);
  });

  it('says a line at a tap, and a whole conversation from its first line to its last', async () => {
    renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    await laidOut(10, 2000);
    fireEvent.click(page().getByRole('button', { name: 'silav. hello' }));
    expect(player.play).toHaveBeenLastCalledWith('silav.m4a');
    expect(page().queryByRole('button', { name: /sêv/ })).toBeNull();

    fireEvent.click(page().getByTestId('book-talk-listen'));
    expect(player.play).toHaveBeenLastCalledWith('a.m4a');
    sound('a.m4a');
    sound(null);
    expect(player.play).toHaveBeenLastCalledWith('b.m4a');
    sound('b.m4a');
    fireEvent.click(page().getByTestId('book-talk-listen'));
    expect(player.stop).toHaveBeenCalledTimes(1);
    const asked = player.play.mock.calls.length;
    sound(null);
    expect(player.play).toHaveBeenCalledTimes(asked);
  });

  it('turns to the next page with a conversation that goes on there', async () => {
    renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    // the opening; the lesson and its words; the conversation's head and first line; its second line
    await laidOut(50, 100);
    while (!page().queryByTestId('book-talk-listen')) next();
    expect(page().queryByText('Ez baş im.')).toBeNull();
    fireEvent.click(page().getByTestId('book-talk-listen'));
    sound('a.m4a');
    sound(null);
    sound('b.m4a');
    expect(page().getByText('Ez baş im.')).toBeTruthy();
  });

  it('covers what everything means, and uncovers a line at a tap until the next time', async () => {
    renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    await laidOut(10, 2000);
    const cover = () => fireEvent.click(screen.getByTestId('book-meanings'));
    cover();
    expect(screen.getByTestId('book-meanings').getAttribute('aria-label')).toBe(en['book.meanings.show']);
    fireEvent.click(page().getByRole('button', { name: 'sêv' }));
    expect(page().getByLabelText('silav')).toBeTruthy();
    expect(page().queryByRole('button', { name: 'sêv' })).toBeNull();
    cover();
    expect(page().getByRole('button', { name: 'silav. hello' })).toBeTruthy();
    cover();
    expect(page().getByRole('button', { name: 'sêv' })).toBeTruthy();
  });

  it('opens its story to be heard, and leads on to the next chapter', async () => {
    renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    await laidOut(10, 2000);
    next();
    next();
    fireEvent.click(page().getByText(en['stories.reader.listen']));
    expect(navigation.navigate).toHaveBeenCalledWith('StoryReader', { slug: 'road-01-mala-hamo' });
    fireEvent.click(page().getByTestId('book-onward'));
    expect(navigation.replace).toHaveBeenCalledWith('BookChapter', { chapter: 2 });
  });

  it('goes back to the cover when the book is not, or no longer, open to its reader', async () => {
    testAuth.client = fakeClient({ 'GET /books/road': ok({ ...CONTENTS, open: false }), 'GET /books/road/1': fail({ code: 'BOOK_PLUS' }) });
    renderWithProviders(<BookChapterScreen chapter={1} onExit={() => undefined} />);
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('Book'));
  });

  it('is followed at last by the months, the numbers, the little words and the back cover', async () => {
    renderWithProviders(<BookChapterScreen chapter="back" onExit={() => undefined} />);
    await laidOut(10, 2000);
    for (const text of ['Çile', 'yek', 'û']) {
      expect(page().getByText(text)).toBeTruthy();
      next();
    }
    expect(page().getByLabelText(`${en['book.blurb']} ${en['book.maker']}`)).toBeTruthy();
  });
});

describe('where a reader stopped', () => {
  it('is kept for each person on this phone, and what cannot be read counts as nowhere', async () => {
    const kept = new Map<string, string>();
    const store = { get: async (k: string) => kept.get(k) ?? null, set: async (k: string, v: string) => void kept.set(k, v) } as unknown as DeviceStore;
    keepPlace('me', { chapter: 2, piece: 'u02s1l1' }, store);
    expect(await placeIn('me', store)).toEqual({ chapter: 2, piece: 'u02s1l1' });
    expect(await placeIn('you', store)).toBeNull();
    kept.set([...kept.keys()][0]!, 'torn');
    expect(await placeIn('me', store)).toBeNull();
  });
});
