import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { preloadCatalogue } from '../i18n/catalogues';
import { renderApp } from '../test/utils';
import { PostPictures, type SlideImage } from './PostPictures';

const pic = (n: number, alt: string | null = null, width: number | null = 1200, height: number | null = 900): SlideImage => ({
  url: `https://cdn.test/${n}.webp`,
  alt,
  width,
  height,
});
const many = (count: number): SlideImage[] => Array.from({ length: count }, (_, i) => pic(i + 1));

/** jsdom has no PointerEvent: a mouse event that says which pointer it was and what kind. */
class TestPointerEvent extends MouseEvent {
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    Object.defineProperty(this, 'pointerType', { value: init.pointerType ?? 'mouse', configurable: true });
    Object.defineProperty(this, 'pointerId', { value: init.pointerId ?? 1, configurable: true });
  }
}
beforeAll(() => {
  if (!('PointerEvent' in window)) Object.defineProperty(window, 'PointerEvent', { value: TestPointerEvent, configurable: true });
});

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('dir');
});

/** Scrolls the slideshow; jsdom has no layout, so the sizes are given. */
function scrollTo(track: HTMLElement, left: number, width = 400): void {
  Object.defineProperty(track, 'clientWidth', { configurable: true, value: width });
  track.scrollLeft = left;
  fireEvent.scroll(track);
}

const show = (count: number) => screen.getByRole('group', { name: `${count} pictures` });
const counter = (count: number) => show(count).querySelector('.pp-counter')!.textContent;

describe('PostPictures', () => {
  it('shows nothing when a post has no pictures', () => {
    const { container } = renderApp(<PostPictures images={[]} />);
    expect(container.querySelector('.pp-single, .pp-strip')).toBeNull();
  });

  it('keeps one picture at its own shape, within limits', () => {
    const { rerender } = renderApp(<PostPictures images={[pic(1, null, 1000, 500)]} />);
    expect(screen.getByRole('group')).toHaveClass('pp-single');
    expect(screen.getByRole('group')).toHaveStyle({ aspectRatio: '1.91' });
    expect(document.querySelector('.pp-counter')).toBeNull();
    // A very tall photo may not take the whole wall.
    rerender(<PostPictures images={[pic(1, null, 500, 2000)]} />);
    expect(screen.getByRole('group')).toHaveStyle({ aspectRatio: '0.8' });
  });

  it('marks a described picture with ALT for sighted readers, and names it by its description', () => {
    renderApp(<PostPictures images={[pic(1, 'A pomegranate tree'), pic(2)]} />);
    const described = screen.getByRole('button', { name: 'Open picture 1 of 2: A pomegranate tree' });
    expect(within(described).getByText('ALT')).toBeInTheDocument();
    const plain = screen.getByRole('button', { name: 'Open picture 2 of 2' });
    expect(within(plain).queryByText('ALT')).toBeNull();
  });

  describe('a slideshow', () => {
    it('shows two or more one at a time in one frame, the first one’s shape, with where you are in the corner', () => {
      renderApp(<PostPictures images={[pic(1, null, 1000, 500), pic(2, null, 500, 2000), pic(3)]} />);
      const strip = show(3);
      expect(strip).toHaveClass('pp-strip');
      expect(strip).toHaveAttribute('aria-roledescription', 'slideshow');
      expect(strip).toHaveStyle({ aspectRatio: '1.91' });
      expect(strip.querySelectorAll('.pp-slide')).toHaveLength(3);
      // Each says which it is or what it shows; the counter and dots are not read out.
      expect(within(strip).getByRole('button', { name: 'Open picture 2 of 3' })).toBeInTheDocument();
      expect(strip.querySelector('.pp-counter')).toHaveAttribute('aria-hidden', 'true');
      expect(counter(3)).toBe('1/3');
      expect(strip.querySelector('.pp-dots')).toHaveAttribute('aria-hidden', 'true');
      expect(strip.querySelectorAll('.pp-dot.is-on')).toHaveLength(1);

      scrollTo(strip.querySelector<HTMLElement>('.pp-track')!, 800);
      expect(counter(3)).toBe('3/3');
      expect(strip.querySelectorAll('.pp-dot')[2]).toHaveClass('is-on');
    });

    it('counts the same way in a right-to-left language, where the row scrolls the other way', () => {
      renderApp(<PostPictures images={[pic(1), pic(2), pic(3)]} />);
      scrollTo(show(3).querySelector<HTMLElement>('.pp-track')!, -400);
      expect(counter(3)).toBe('2/3');
    });

    it('offers a button to the next and the previous picture, never past either end, and says where it went', async () => {
      renderApp(<PostPictures images={[pic(1), pic(2)]} />);
      expect(screen.queryByRole('button', { name: 'Previous picture' })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Next picture' }));
      expect(counter(2)).toBe('2/2');
      expect(screen.queryByRole('button', { name: 'Next picture' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Previous picture' })).toBeInTheDocument();
      expect(show(2).querySelector('[aria-live="polite"]')?.textContent).toBe('Picture 2 of 2');
    });

    it('moves with the arrow keys while it has focus, the focus going with it', async () => {
      renderApp(<PostPictures images={many(4)} />);
      screen.getByRole('button', { name: 'Open picture 1 of 4' }).focus();
      await userEvent.keyboard('{ArrowRight}');
      expect(counter(4)).toBe('2/4');
      expect(screen.getByRole('button', { name: 'Open picture 2 of 4' })).toHaveFocus();
      await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
      expect(counter(4)).toBe('1/4');
    });

    it('turns its dots into a sliding window of seven past seven pictures, smaller toward an end with more beyond', () => {
      renderApp(<PostPictures images={many(12)} />);
      const strip = show(12);
      const dots = () => [...strip.querySelectorAll<HTMLElement>('.pp-dot')];
      expect(dots()).toHaveLength(7);
      expect(dots()[6]).toHaveClass('is-far');
      expect(dots()[0]).not.toHaveClass('is-far');

      scrollTo(strip.querySelector<HTMLElement>('.pp-track')!, 2400);
      expect(counter(12)).toBe('7/12');
      expect(dots().map((d) => d.dataset.i)).toEqual(['3', '4', '5', '6', '7', '8', '9']);
      expect(dots()[0]).toHaveClass('is-far');
      expect(dots()[3]).toHaveClass('is-on');
    });

    it('loads only the pictures near the one shown, and more as they come near', () => {
      renderApp(<PostPictures images={many(12)} />);
      const strip = show(12);
      const loaded = () => strip.querySelectorAll('.pp-slide img').length;
      expect(loaded()).toBe(3);
      // the next picture is asked for at once, the rest when the reader gets close
      expect(strip.querySelectorAll('.pp-slide img')[1]).toHaveAttribute('loading', 'eager');
      scrollTo(strip.querySelector<HTMLElement>('.pp-track')!, 2000);
      expect(loaded()).toBe(8);
    });

    it('shows its author a picture still being checked, and a gap where one was taken down', () => {
      renderApp(
        <PostPictures
          images={[
            { ...pic(1), state: 'clear' },
            { ...pic(2), state: 'held' },
            { url: null, alt: null, width: null, height: null, state: 'removed' },
          ]}
        />,
      );
      expect(within(screen.getByRole('button', { name: 'Open picture 2 of 3' })).getByText('Being checked')).toBeInTheDocument();
      const gone = screen.getByRole('img', { name: 'Removed for breaking Hevalo’s rules. Only you can see it was here.' });
      expect(gone.querySelector('img')).toBeNull();
    });

    it('opens a picture full size, and lands on the one last seen there when it closes', async () => {
      renderApp(<PostPictures images={[pic(1, 'Mountains'), pic(2), pic(3)]} />);
      await userEvent.click(screen.getByRole('button', { name: 'Open picture 1 of 3: Mountains' }));
      expect(screen.getByRole('dialog', { name: 'Picture 1 of 3' })).toBeInTheDocument();
      await userEvent.keyboard('{ArrowRight}{ArrowRight}{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(counter(3)).toBe('3/3');
    });
  });

  describe('the full-screen view', () => {
    it('opens on the picture chosen, with its description under it', async () => {
      renderApp(<PostPictures images={[pic(1, 'Sunrise'), pic(2, 'Mountains')]} />);
      await userEvent.click(screen.getByRole('button', { name: 'Open picture 2 of 2: Mountains' }));

      const dialog = screen.getByRole('dialog', { name: 'Picture 2 of 2' });
      expect(within(dialog).getByRole('img', { name: 'Mountains' })).toHaveAttribute('src', 'https://cdn.test/2.webp');
      expect(within(dialog).getByText('2 of 2')).toBeInTheDocument();
      // Focus starts on Close.
      expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus();
    });

    it('moves with the arrow keys and the buttons, stopping at either end', async () => {
      renderApp(<PostPictures images={[pic(1, 'One'), pic(2, 'Two'), pic(3, 'Three')]} />);
      await userEvent.click(screen.getByRole('button', { name: 'Open picture 1 of 3: One' }));
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByRole('button', { name: 'Previous picture' })).toHaveAttribute('aria-disabled', 'true');

      await userEvent.keyboard('{ArrowRight}');
      expect(screen.getByRole('img', { name: 'Two' })).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Next picture' }));
      expect(screen.getByRole('img', { name: 'Three' })).toBeInTheDocument();
      // at the end it stays where it is, and keeps focus there
      const next = within(dialog).getByRole('button', { name: 'Next picture' });
      expect(next).toHaveAttribute('aria-disabled', 'true');
      expect(next).toHaveFocus();
      await userEvent.keyboard('{ArrowRight}');
      expect(screen.getByRole('img', { name: 'Three' })).toBeInTheDocument();
      await userEvent.keyboard('{ArrowLeft}');
      expect(screen.getByRole('img', { name: 'Two' })).toBeInTheDocument();
    });

    it('follows a swipe, the next picture coming from the reading direction', async () => {
      renderApp(<PostPictures images={[pic(1, 'One'), pic(2, 'Two')]} />);
      await userEvent.click(screen.getByRole('button', { name: 'Open picture 1 of 2: One' }));
      const figure = screen.getByRole('dialog').querySelector('figure')!;
      fireEvent.pointerDown(figure, { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 200 });
      fireEvent.pointerMove(figure, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 205 });
      fireEvent.pointerUp(figure, { pointerId: 1, pointerType: 'touch', clientX: 180, clientY: 205 });
      expect(screen.getByRole('img', { name: 'Two' })).toBeInTheDocument();
      // a small nudge is not a swipe
      fireEvent.pointerDown(figure, { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 200 });
      fireEvent.pointerUp(figure, { pointerId: 2, pointerType: 'touch', clientX: 220, clientY: 200 });
      expect(screen.getByRole('img', { name: 'Two' })).toBeInTheDocument();
    });

    it('reverses the arrow keys for a right-to-left language, so "next" goes the reading way', async () => {
      localStorage.setItem('hevalo_locale', 'ckb');
      await preloadCatalogue();
      renderApp(<PostPictures images={[pic(1, 'One'), pic(2, 'Two')]} />);
      await userEvent.click(screen.getAllByRole('button')[0]!);

      await userEvent.keyboard('{ArrowLeft}');
      expect(screen.getByRole('img', { name: 'Two' })).toBeInTheDocument();
    });

    it('keeps each picture’s stickers on it, fitted as the picture is, in the post and opened large', async () => {
      const heart = { kind: 'heart' as const, x: 500, y: 300, size: 170, turn: -8 };
      const { unmount } = renderApp(<PostPictures images={[pic(1)]} stickers={new Map([[0, [heart]]])} />);
      // one picture fills its frame, and its stickers are cropped with it
      expect(document.querySelectorAll('.pp-single .stk-over.is-cover img[alt=""]')).toHaveLength(1);
      unmount();
      renderApp(<PostPictures images={[pic(1), pic(2)]} stickers={new Map([[1, [heart, { ...heart, kind: 'star' }]]])} />);
      const cells = screen.getAllByRole('button', { name: /^Open picture/ });
      expect(cells.map((cell) => cell.querySelectorAll('.stk-over.is-contain img').length)).toEqual([0, 2]);
      await userEvent.click(cells[1]!);
      const dialog = screen.getByRole('dialog', { name: 'Picture 2 of 2' });
      const over = dialog.querySelector<HTMLElement>('.pp-shot .stk-over.is-contain')!;
      expect(over.querySelectorAll('img')).toHaveLength(2);
      expect(over.style.getPropertyValue('--ratio')).toBe(String(1200 / 900));
      // they are part of the picture: the picture alone is named
      expect(within(dialog).getAllByRole('img')).toHaveLength(1);
    });

    it('closes with Escape and gives focus back to the picture that was opened', async () => {
      renderApp(<PostPictures images={[pic(1), pic(2)]} />);
      const second = screen.getByRole('button', { name: 'Open picture 2 of 2' });
      await userEvent.click(second);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      // An undescribed picture still says what it is.
      expect(screen.getByRole('img', { name: 'Picture 2, no description' })).toBeInTheDocument();

      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(second).toHaveFocus();
    });

    it('keeps Tab inside the viewer', async () => {
      renderApp(<PostPictures images={[pic(1), pic(2)]} />);
      await userEvent.click(screen.getByRole('button', { name: 'Open picture 1 of 2' }));
      const dialog = screen.getByRole('dialog');
      const close = within(dialog).getByRole('button', { name: 'Close' });
      const next = within(dialog).getByRole('button', { name: 'Next picture' });
      expect(close).toHaveFocus();
      await userEvent.tab({ shift: true });
      expect(next).toHaveFocus();
      await userEvent.tab();
      expect(close).toHaveFocus();
    });

    it('has no arrows for a single picture', async () => {
      renderApp(<PostPictures images={[pic(1, 'Only one')]} />);
      await userEvent.click(screen.getByRole('button', { name: 'Open picture 1 of 1: Only one' }));
      const dialog = screen.getByRole('dialog', { name: 'Picture' });
      expect(within(dialog).queryByRole('button', { name: 'Next picture' })).toBeNull();
      expect(within(dialog).queryByText('1 of 1')).toBeNull();
    });
  });
});
