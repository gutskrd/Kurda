// @vitest-environment jsdom
/**
 * A reported letter in the case view: its paper and drawing drawn from the
 * shared art, the drawing hidden until the moderator looks, its notes placed
 * on the sheet and listed, and the notes of the letters round it.
 */
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { PAPER_H, PAPER_W, type EvidenceSnapshot, type LetterDecor } from '@kurda/shared';
import { decorLength, letterDecorOf, notePlacement, paperName } from '../moderation';
import { renderUi } from '../test/render';
import { Snapshot } from './CaseEvidence';

const decor: LetterDecor = {
  paper: { style: 'margin', tone: 'rose', ink: 'crimson' },
  strokes: [{ tool: 'brush', color: 'leaf', width: 30, points: [100, 400, 180, 460, 260, 400] }],
  notes: [
    { text: 'Ji bo te!', x: 500, y: 300, size: 'm', color: 'sun', turn: -8 },
    { text: 'سڵاو', x: 250, y: 900, size: 'l', color: 'navy', turn: 4 },
  ],
};

const snapshot = (over: Partial<EvidenceSnapshot> = {}): EvidenceSnapshot => ({
  targetType: 'letter',
  targetId: '6a1f0000-0000-4000-8000-000000000001',
  capturedAt: new Date().toISOString(),
  author: { id: '7d1c2c1e-0000-4000-8000-0000000000aa', username: 'baran' },
  text: 'Silav! Tu çawa yî?',
  createdAt: new Date().toISOString(),
  status: 'delivered',
  mediaKeys: [],
  decor,
  ...over,
});

/** The sheet's picture, decoded back to the SVG it was drawn from. */
const sheetSvg = (): string => decodeURIComponent((screen.getByRole('img', { name: /Lined with a margin/ }) as HTMLImageElement).src.split(',')[1]!);

describe('the letter’s paper, as data', () => {
  it('reads back a decor only as the letter’s own checks allow, and says when one cannot be drawn', () => {
    expect(letterDecorOf(null)).toEqual({ decor: null, unreadable: false });
    expect(letterDecorOf(undefined)).toEqual({ decor: null, unreadable: false });
    expect(letterDecorOf(decor)).toEqual({ decor, unreadable: false });
    expect(letterDecorOf({ paper: { style: 'lined', tone: 'cream', ink: '"><script>' } })).toEqual({ decor: null, unreadable: true });
    expect(letterDecorOf({ ...decor, strokes: [{ ...decor.strokes[0], points: ['<g/>', 1] }] }).unreadable).toBe(true);
  });

  it('names a paper, and draws as much sheet as the drawing and notes reach', () => {
    expect(paperName(decor.paper)).toBe('Lined with a margin · rose · crimson ink');
    expect(paperName({ style: 'grid', tone: 'night', ink: 'gold' })).toBe('Squared · night · gold ink');
    expect(decorLength(decor)).toBe(PAPER_H);
    expect(decorLength({ ...decor, strokes: [{ ...decor.strokes[0]!, points: [10, 2000] }] })).toBeGreaterThan(2000);
    expect(decorLength({ ...decor, strokes: [{ ...decor.strokes[0]!, points: [10, PAPER_H * 2] }] })).toBe(PAPER_H * 2);
  });

  it('places a note where its writer put it, at its size, turned as it was', () => {
    expect(notePlacement(decor.notes[0]!, PAPER_H)).toEqual({ left: '50%', top: '21.22%', fontSize: '4.2cqw', transform: 'translate(-50%, -50%) rotate(-8deg)' });
    expect(notePlacement({ ...decor.notes[0]!, x: PAPER_W, y: PAPER_H * 2 }, PAPER_H * 2)).toMatchObject({ left: '100%', top: '100%' });
  });
});

describe('a reported letter in the case', () => {
  it('shows its paper and notes at once, and its drawing only when the moderator looks', async () => {
    renderUi(<Snapshot snapshot={snapshot()} media={[]} sensitive={false} />);
    expect(screen.getByText('Silav! Tu çawa yî?')).toBeTruthy();
    expect(screen.getByText('Lined with a margin · rose · crimson ink')).toBeTruthy();
    expect(screen.getByText('Drawn on: 1 line')).toBeTruthy();
    // The paper is drawn, but not yet what is on it.
    expect(sheetSvg()).not.toContain('stroke-linecap="round" stroke-linejoin="round"');
    // Its notes are on the sheet where they were put, and listed to read.
    const list = screen.getByRole('heading', { name: 'The 2 notes on it' }).parentElement!;
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Ji bo te!', 'سڵاو']);
    expect(screen.getAllByText('Ji bo te!')).toHaveLength(2);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Show drawing' }));
    expect(sheetSvg()).toContain('stroke-linecap="round" stroke-linejoin="round"');
    expect(screen.getByRole('img', { name: /drawn on/ })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hide again' }));
    expect(screen.getByRole('button', { name: 'Show drawing' })).toBeTruthy();
  });

  it('shows a post of several pages sheet by sheet, each with its own drawing to look at', async () => {
    const pages = [{ strokes: decor.strokes, notes: [{ text: 'Wer!', x: 500, y: 300, size: 'm', color: 'navy', turn: 0 }] }];
    const written = { ...decor, strokes: [], notes: [], pages } as LetterDecor;
    renderUi(<Snapshot snapshot={snapshot({ targetType: 'library_post', decor: written })} media={[]} sensitive={false} />);
    expect(within(screen.getByRole('region', { name: 'Page 1 of 2' })).queryByRole('button')).toBeNull();
    const second = within(screen.getByRole('region', { name: 'Page 2 of 2' }));
    expect(second.getAllByText('Wer!').length).toBeGreaterThan(0);
    await userEvent.click(second.getByRole('button', { name: 'Show drawing' }));
    expect(second.getByRole('img', { name: /drawn on/ })).toBeTruthy();
  });

  it('shows what is drawn beside a post’s pictures where its pages are of several kinds', () => {
    const bare = { strokes: [], notes: [] };
    const mixed = { ...decor, pages: [{ ...bare, picture: 0 }, { ...bare, poll: true }, { ...bare, picture: 1 }] } as LetterDecor;
    expect(letterDecorOf(mixed)).toEqual({ decor: mixed, unreadable: false });
    expect(letterDecorOf({ ...mixed, pages: [{ ...bare, picture: 4 }] }).unreadable).toBe(true);
    renderUi(<Snapshot snapshot={snapshot({ targetType: 'library_post', decor: mixed })} media={[]} sensitive={false} />);
    expect(screen.getAllByRole('region').map((page) => page.getAttribute('aria-label'))).toEqual(expect.arrayContaining(['Page 1 of 4', 'Page 3 of 4']));
    expect(screen.queryByRole('region', { name: 'Page 2 of 4' })).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Page 1 of 4' })).getByRole('button', { name: 'Show drawing' })).toBeTruthy();
  });

  it('shows a post made together maker by maker, each picture with whoever laid it', () => {
    const line = decor.strokes[0]!;
    const print = (picture: number) => ({ picture, x: 400, y: 500, size: 520, turn: 0 });
    const parts = [
      { id: 'u-1', username: 'rojda', decor: { paper: decor.paper, strokes: Array.from({ length: 320 }, () => line), notes: [] }, pictures: [] },
      { id: 'u-2', username: 'baran', decor: { paper: decor.paper, strokes: [], notes: [], photos: [print(0)] }, pictures: ['image/b.webp'] },
    ] as NonNullable<EvidenceSnapshot['parts']>;
    const whole = { paper: decor.paper, strokes: [], notes: [], photos: [print(0)] } as LetterDecor;
    const pictures = [{ mediaKey: 'image/b.webp', altText: null }];
    renderUi(<Snapshot snapshot={snapshot({ targetType: 'library_post', decor: whole, parts, pictures, mediaKeys: ['image/b.webp'] })} media={[]} sensitive={false} />);
    // More lines than one person's sheet carries are still drawn.
    const rojda = within(screen.getByRole('region', { name: 'What @rojda added' }));
    expect(rojda.getByText('Drawn on: 320 lines')).toBeTruthy();
    const baran = screen.getByRole('region', { name: 'What @baran added' });
    expect(baran.querySelector('.evidence-media')?.children).toHaveLength(1);
    expect(baran.querySelector('.letter-sheet')).toBeNull();
    expect(document.querySelectorAll('.evidence-media')).toHaveLength(1);
  });

  it('puts each voice on a post made together with whoever spoke it', () => {
    const blank = { paper: decor.paper, strokes: [], notes: [] } as LetterDecor;
    const parts = [
      { id: 'u-1', username: 'rojda', decor: blank, pictures: [], voice: 'voice-note/r' },
      { id: 'u-2', username: 'baran', decor: blank, pictures: [], voice: 'voice-note/b' },
    ] as NonNullable<EvidenceSnapshot['parts']>;
    renderUi(<Snapshot snapshot={snapshot({ targetType: 'library_post', decor: blank, parts, pictures: [], mediaKeys: ['voice-note/r', 'voice-note/b'] })} media={[]} sensitive={false} />);
    for (const name of ['What @rojda added', 'What @baran added']) expect(screen.getByRole('region', { name }).querySelector('.evidence-media')?.children).toHaveLength(1);
    expect(document.querySelectorAll('.evidence-media')).toHaveLength(2);
  });

  it('asks first when the case may be about the abuse of a child', async () => {
    renderUi(<Snapshot snapshot={snapshot()} media={[]} sensitive={true} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Show drawing' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/child sexual abuse material/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Show it' }));
    expect(sheetSvg()).toContain('stroke-linecap="round" stroke-linejoin="round"');
  });

  it('says a letter was on the plain paper, or that its paper cannot be drawn, and shows nothing of it for evidence kept before', () => {
    const plain = renderUi(<Snapshot snapshot={snapshot({ decor: null })} media={[]} sensitive={false} />);
    expect(screen.getByText(/plain default paper/)).toBeTruthy();
    plain.unmount();
    const broken = renderUi(<Snapshot snapshot={snapshot({ decor: { paper: 'x' } as never })} media={[]} sensitive={false} />);
    expect(screen.getByText(/cannot be drawn/)).toBeTruthy();
    broken.unmount();
    // Evidence frozen before letters had paper has no decor at all.
    const older = snapshot();
    delete older.decor;
    renderUi(<Snapshot snapshot={older} media={[]} sensitive={false} />);
    expect(screen.queryByText(/default paper|cannot be drawn|notes on it/)).toBeNull();
  });

  it('lists the notes of the letters round it, and which were drawn on', () => {
    const context = [
      { id: 'a', senderId: 'x', username: 'rojda', kind: 'letter', body: 'Silav!', createdAt: new Date().toISOString(), reported: false, notes: ['Roj baş'], drawn: true },
      { id: 'b', senderId: 'y', username: 'baran', kind: 'letter', body: 'Spas', createdAt: new Date().toISOString(), reported: true },
    ];
    renderUi(<Snapshot snapshot={snapshot({ context })} media={[]} sensitive={false} />);
    const lines = screen.getAllByRole('listitem').filter((li) => li.classList.contains('chat-line'));
    expect(within(lines[0]!).getByText('Roj baş')).toBeTruthy();
    expect(within(lines[0]!).getByText('Drawn on')).toBeTruthy();
    expect(within(lines[1]!).queryByText('Drawn on')).toBeNull();
  });

  it('marks the reported letter, and the others as context kept to judge it', () => {
    const context = [
      { id: 'a', senderId: 'x', username: 'rojda', kind: 'letter', body: 'Silav!', createdAt: new Date().toISOString(), reported: false },
      { id: 'b', senderId: 'y', username: 'baran', kind: 'letter', body: 'Spas', createdAt: new Date().toISOString(), reported: true },
    ];
    renderUi(<Snapshot snapshot={snapshot({ context })} media={[]} sensitive={false} />);
    expect(screen.getByRole('heading', { name: 'The letters around it' })).toBeTruthy();
    expect(screen.getByText(/One other from the same correspondence, kept with the report so it can be judged/)).toBeTruthy();
    const lines = screen.getAllByRole('listitem').filter((li) => li.classList.contains('chat-line'));
    expect(within(lines[0]!).getByText('Context')).toBeTruthy();
    expect(within(lines[1]!).getByText('Reported letter')).toBeTruthy();
    expect(lines[1]!.getAttribute('aria-current')).toBe('true');
  });

  it('says a flagged letter is shown alone, without the letters around it', () => {
    renderUi(<Snapshot snapshot={snapshot({ context: [] })} media={[]} sensitive={false} flagged />);
    expect(screen.getByText(/An automatic check flagged this one alone/)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'The letters around it' })).toBeNull();
  });
});
