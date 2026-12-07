import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_PAPER, STICKERS_MAX, STICKER_SETS, STICKER_SIZES, STICKER_TURN_MAX, type PaperSticker } from '@kurda/shared';
import { decorated, pictureStickers } from '../feed/PostPaper';
import { renderApp } from '../test/utils';
import { PaperStickers, PictureStickers, StickerBoard, StickerTray, pictureRoom } from './Stickers';

/* The stickers: the tray they are picked from, the board they are placed on, and how they are read. */

/** jsdom has no PointerEvent: a mouse event that says which pointer it was and what kind. */
class TestPointerEvent extends MouseEvent {
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    Object.defineProperty(this, 'pointerId', { value: init.pointerId ?? 1, configurable: true });
    Object.defineProperty(this, 'pointerType', { value: init.pointerType ?? 'mouse', configurable: true });
  }
}
beforeAll(() => {
  if (!('PointerEvent' in window)) Object.defineProperty(window, 'PointerEvent', { value: TestPointerEvent, configurable: true });
});

afterEach(() => localStorage.clear());

const tea: PaperSticker = { kind: 'tea', x: 500, y: 400, size: 170, turn: 0 };

/** A board holding its own stickers, as a composer does, with every change and settle kept. */
function Board({ start, onChange, onSettle, onEmptied, fresh = null }: {
  start: PaperSticker[];
  onChange: (next: PaperSticker[], gesture?: boolean) => void;
  onSettle?: () => void;
  onEmptied?: () => void;
  fresh?: number | null;
}): React.JSX.Element {
  const [stickers, setStickers] = useState(start);
  const [chosen, setChosen] = useState<number | null>(null);
  const [popping, setPopping] = useState(fresh);
  return (
    <>
      <StickerBoard
        stickers={stickers}
        room={{ w: 1000, h: 1400 }}
        chosen={chosen}
        onChoose={setChosen}
        onChange={(next, gesture) => {
          setStickers(next);
          onChange(next, gesture);
        }}
        onSettle={onSettle ?? (() => undefined)}
        fresh={popping}
        onPopped={() => setPopping(null)}
        hintId="sticker-hint"
        label="Stickers on your paper"
        onEmptied={onEmptied}
      />
      <p id="sticker-hint">Drag a sticker to move it.</p>
    </>
  );
}

describe('the sticker tray', () => {
  it('offers each set in its own tab, and sticks on the one picked', async () => {
    const onPick = vi.fn();
    renderApp(<StickerTray count={0} onPick={onPick} />);
    const sets = screen.getAllByRole('radio');
    expect(sets.map((r) => r.closest('label')?.textContent)).toEqual(['Hevalo', 'Kurdish', 'Fun']);
    expect(sets[0]).toBeChecked();
    expect(within(screen.getByRole('group', { name: 'Hevalo' })).getAllByRole('button')).toHaveLength(STICKER_SETS.hevalo.length);
    await userEvent.click(screen.getByRole('radio', { name: 'Kurdish' }));
    const kurdish = screen.getByRole('group', { name: 'Kurdish' });
    expect(within(kurdish).getAllByRole('button')).toHaveLength(STICKER_SETS.kurdish.length);
    await userEvent.click(within(kurdish).getByRole('button', { name: 'Glass of tea' }));
    expect(onPick).toHaveBeenCalledWith('tea');
  });

  it('says when the sheet holds all the stickers it may, and sticks on no more', async () => {
    const onPick = vi.fn();
    renderApp(<StickerTray count={STICKERS_MAX} onPick={onPick} />);
    expect(screen.getByRole('status')).toHaveTextContent(`That’s ${STICKERS_MAX} stickers, as many as fit. Take one off to add another.`);
    const first = screen.getByRole('button', { name: 'Hevalo the deer' });
    expect(first).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(first);
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe('the sticker board', () => {
  it('names each sticker for what it shows, and pops the one just stuck on', () => {
    renderApp(<Board start={[tea, { ...tea, kind: 'heart' }]} onChange={vi.fn()} fresh={1} />);
    const board = screen.getByRole('group', { name: 'Stickers on your paper' });
    const heart = within(board).getByRole('button', { name: 'Sticker: Heart' });
    expect(within(board).getByRole('button', { name: 'Sticker: Glass of tea' })).toHaveAccessibleDescription('Drag a sticker to move it.');
    expect(heart.parentElement).toHaveClass('is-new');
    fireEvent.animationEnd(heart.parentElement!);
    expect(heart.parentElement).not.toHaveClass('is-new');
  });

  it('moves, sizes and turns the sticker with the keys, inside the limits, and settles when a key is let go', () => {
    const onChange = vi.fn();
    const onSettle = vi.fn();
    renderApp(<Board start={[tea]} onChange={onChange} onSettle={onSettle} />);
    const sticker = screen.getByRole('button', { name: 'Sticker: Glass of tea' });
    const last = (): PaperSticker => onChange.mock.lastCall![0][0];
    fireEvent.keyDown(sticker, { key: 'ArrowRight' });
    expect(last()).toMatchObject({ x: 508, y: 400 });
    expect(onChange.mock.lastCall![1]).toBe(true);
    fireEvent.keyUp(sticker, { key: 'ArrowRight' });
    expect(onSettle).toHaveBeenCalledTimes(1);
    expect(sticker).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(sticker, { key: 'ArrowUp', shiftKey: true });
    expect(last()).toMatchObject({ x: 508, y: 360 });
    fireEvent.keyDown(sticker, { key: '+' });
    expect(last().size).toBe(180);
    fireEvent.keyDown(sticker, { key: '-' });
    fireEvent.keyDown(sticker, { key: '-' });
    expect(last().size).toBe(160);
    fireEvent.keyDown(sticker, { key: ']' });
    expect(last().turn).toBe(5);
    fireEvent.keyDown(sticker, { key: '[' });
    fireEvent.keyDown(sticker, { key: '[' });
    expect(last().turn).toBe(-5);
    for (let i = 0; i < 30; i++) fireEvent.keyDown(sticker, { key: '+' });
    for (let i = 0; i < 20; i++) fireEvent.keyDown(sticker, { key: ']' });
    expect(last()).toMatchObject({ size: STICKER_SIZES[1], turn: STICKER_TURN_MAX });
    // Escape lets it go without closing whatever the board is in.
    expect(fireEvent.keyDown(sticker, { key: 'Escape' })).toBe(false);
    expect(sticker).toHaveAttribute('aria-pressed', 'false');
  });

  it('drags a sticker with the pointer and settles where it is let go', () => {
    const onChange = vi.fn();
    const onSettle = vi.fn();
    renderApp(<Board start={[tea]} onChange={onChange} onSettle={onSettle} />);
    const sticker = screen.getByRole('button', { name: 'Sticker: Glass of tea' });
    fireEvent.pointerDown(sticker, { clientX: 100, clientY: 100, button: 0 });
    fireEvent.pointerMove(sticker, { clientX: 160, clientY: 80 });
    expect(onChange.mock.lastCall).toEqual([[{ ...tea, x: 560, y: 380 }], true]);
    fireEvent.pointerUp(sticker, { clientX: 160, clientY: 80 });
    expect(onSettle).toHaveBeenCalledTimes(1);
    // the chosen one shows its corner and the button to take it off
    expect(screen.getByRole('button', { name: 'Take the sticker off' })).toBeInTheDocument();
    // a press on the empty board lets it go, and so does one anywhere else
    fireEvent.pointerDown(screen.getByRole('group', { name: 'Stickers on your paper' }));
    expect(screen.queryByRole('button', { name: 'Take the sticker off' })).toBeNull();
    fireEvent.click(sticker);
    expect(screen.getByRole('button', { name: 'Take the sticker off' })).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByText('Drag a sticker to move it.'));
    expect(screen.queryByRole('button', { name: 'Take the sticker off' })).toBeNull();
  });

  it('takes a sticker off with Delete or its button, the focus going on to the next and then elsewhere', async () => {
    const onChange = vi.fn();
    const onEmptied = vi.fn();
    renderApp(<Board start={[tea, { ...tea, kind: 'rose' }]} onChange={onChange} onEmptied={onEmptied} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Sticker: Glass of tea' }), { key: 'Delete' });
    expect(onChange.mock.lastCall![0]).toEqual([{ ...tea, kind: 'rose' }]);
    const rose = screen.getByRole('button', { name: 'Sticker: Rose' });
    await waitFor(() => expect(rose).toHaveFocus());
    await userEvent.click(rose);
    await userEvent.click(screen.getByRole('button', { name: 'Take the sticker off' }));
    expect(onChange.mock.lastCall![0]).toEqual([]);
    expect(onEmptied).toHaveBeenCalledTimes(1);
  });
});

describe('stickers, read', () => {
  it('shows the stickers on a sheet as pictures nobody has to hear, and leaves those on a post’s pictures to them', () => {
    const { container } = renderApp(<PaperStickers stickers={[tea, { ...tea, kind: 'rose', on: 0 }]} />);
    const layer = container.querySelector('.stk-layer')!;
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    const shown = layer.querySelectorAll('img');
    expect(shown).toHaveLength(1);
    expect(shown[0]).toHaveAttribute('alt', '');
    expect(shown[0]!.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
    expect((shown[0] as HTMLElement).style.getPropertyValue('--turn')).toBe('0deg');
  });

  it('lays the stickers on a picture over it at the picture’s own shape, once that is known', () => {
    const { container, rerender } = renderApp(<PictureStickers stickers={[tea]} ratio={null} fit="cover" />);
    expect(container.querySelector('.stk-over')).toBeNull();
    rerender(<PictureStickers stickers={[tea]} ratio={1.5} fit="contain" />);
    const over = container.querySelector<HTMLElement>('.stk-over')!;
    expect(over).toHaveClass('is-contain');
    expect(over.style.getPropertyValue('--ratio')).toBe('1.5');
    expect(over.querySelectorAll('img[alt=""]')).toHaveLength(1);
  });

  it('gives a picture as much room down as its shape, and no more than the shared limit', () => {
    expect(pictureRoom(2)).toEqual({ w: 1000, h: 500 });
    expect(pictureRoom(0.1)).toEqual({ w: 1000, h: 4000 });
  });

  it('puts a post on paper for the stickers on its paper, and not for those on its pictures alone', () => {
    const plain = { paper: DEFAULT_PAPER, strokes: [], notes: [] };
    expect(decorated({ ...plain, stickers: [{ ...tea, on: 0 }] })).toBe(false);
    expect(decorated({ ...plain, stickers: [tea] })).toBe(true);
    const on = pictureStickers({ ...plain, stickers: [tea, { ...tea, on: 1 }, { ...tea, kind: 'rose', on: 1 }] });
    expect([...on.keys()]).toEqual([1]);
    expect(on.get(1)!.map((s) => s.kind)).toEqual(['tea', 'rose']);
  });
});
