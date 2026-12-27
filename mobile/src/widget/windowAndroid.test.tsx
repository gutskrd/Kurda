/*
 * "Hevalo's window" as Android draws it: the same scene, number and line as on iPhone, laid out for the room a launcher gives.
 */
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

vi.mock('react-native', () => import('react-native-web'));
// The widget library's components by the names its tree builder reads; this checks what is drawn, not how the library draws it.
vi.mock('react-native-android-widget', () => {
  const piece = (name: string) => Object.assign(() => null, { __name__: name });
  return { FlexWidget: piece('Flex'), OverlapWidget: piece('Overlap'), TextWidget: piece('Text'), ImageWidget: piece('Image'), SvgWidget: piece('Svg') };
});

const { WindowWidget, isWide } = await import('./android/WindowWidget');
const { WINDOW_PICTURES } = await import('./android/windowPictures.android');
const { NOTHING_OWN, windowView } = await import('./window');
const { windowFire } = await import('./windowFires');

type Piece = { name: string; props: Record<string, unknown> & { style?: Record<string, unknown> }; children: Piece[] };

/** The drawing as the library reads it: the app's own pieces run, the library's kept. */
function drawn(node: unknown): Piece[] {
  if (Array.isArray(node)) return node.flatMap(drawn);
  if (!node || typeof node !== 'object') return [];
  const { type, props } = node as ReactElement<Record<string, unknown>>;
  const name = (type as { __name__?: string }).__name__;
  if (name === undefined) return drawn((type as (p: unknown) => unknown)(props));
  return [{ name, props: props as Piece['props'], children: drawn(props.children) }];
}
const all = (pieces: Piece[]): Piece[] => pieces.flatMap((p) => [p, ...all(p.children)]);

const noon = new Date(2026, 11, 27, 12, 0);
const day = { streak: 12, counts: true, activeOn: '2026-12-26', learnedOn: '2026-12-26' };
const done = { streak: 13, counts: true, activeOn: '2026-12-27', learnedOn: '2026-12-27' };

const OWN = 'data:image/jpeg;base64,AAAA' as const;

function draw(over: { left?: typeof day | null; width?: number; height?: number; locale?: 'en' | 'ckb'; own?: { words?: string; pictures?: string[] } } = {}) {
  const { left = day, width = 160, height = 200, locale = 'en', own } = over;
  const view = windowView(left, noon, locale, { ...NOTHING_OWN, ...own });
  const pieces = all(drawn(<WindowWidget view={view} pictures={WINDOW_PICTURES} picture={view.picture ? OWN : null} width={width} height={height} locale={locale} />));
  return {
    view,
    pieces,
    root: pieces[0]!,
    texts: pieces.filter((p) => p.name === 'Text').map((p) => p.props.text),
    pictures: pieces.filter((p) => p.name === 'Image').map((p) => p.props.image),
  };
}

describe('Hevalo’s window on Android', () => {
  it('shows the scene, the fire and the number, and the line on the boards, and opens the next lesson', () => {
    const { view, root, texts, pictures } = draw();
    expect(texts).toEqual(['12', view.line]);
    expect(pictures).toEqual([WINDOW_PICTURES.boards, WINDOW_PICTURES.scenes.apple, windowFire(12)]);
    expect(root.props).toMatchObject({ clickAction: 'OPEN_URI', clickActionData: { uri: 'hevalo://app/learn/next' }, accessibilityLabel: `12 days. ${view.line}` });
  });

  it('paints the sign green once today is done', () => {
    const sign = (left: typeof day) => draw({ left }).pieces.find((p) => p.props.style?.height === 32)?.props.style?.backgroundColor;
    expect(sign(done)).not.toBe(sign(day));
    expect(draw({ left: done }).pictures).toContain(WINDOW_PICTURES.scenes.pleased);
  });

  it('gives the whole of a low widget to the window, so nobody on the sill loses their feet', () => {
    expect(draw({ width: 160, height: 150 }).texts).toEqual(['12']);
    // The line is still said to a screen reader.
    expect(draw({ width: 160, height: 150 }).root.props.accessibilityLabel).toContain(draw().view.line);
  });

  it('gives a long line a third row on a narrow widget', () => {
    const line = (locale: 'en' | 'ckb', width: number) => draw({ left: done, locale, width, height: 260 }).pieces.filter((p) => p.name === 'Text').at(-1)?.props.maxLines;
    expect([line('ckb', 160), line('en', 160), line('ckb', 260)]).toEqual([3, 2, 2]);
  });

  it('puts the boards beside the window when it is wide, on the side the language reads towards', () => {
    expect([isWide(160, 200), isWide(330, 160)]).toEqual([false, true]);
    const order = (locale: 'en' | 'ckb') => {
      const row = draw({ width: 330, height: 160, locale }).pieces.find((p) => p.name === 'Flex' && p.props.style?.flexDirection === 'row');
      return row?.children.map((c) => c.name);
    };
    expect(order('en')).toEqual(['Image', 'Flex']);
    expect(order('ckb')).toEqual(['Flex', 'Image']);
    expect(draw({ width: 330, height: 160 }).texts.slice(0, 2)).toEqual(['12', 'days']);
  });

  it('marks today as done without a number for a learner who is shown none', () => {
    const { texts, pieces, view } = draw({ left: { ...done, counts: false } });
    expect(texts).toEqual([view.line]);
    expect(pieces.some((p) => p.name === 'Svg')).toBe(true);
  });

  it('leaves a picture of their own whole, and puts the boards under it for words of their own', () => {
    const alone = draw({ own: { pictures: ['a.jpg'] } });
    expect(alone.pictures).toEqual([WINDOW_PICTURES.boards, OWN, windowFire(12)]);
    expect(alone.texts).toEqual(['12']);
    const spoken = draw({ own: { pictures: ['a.jpg'], words: 'For my grandmother' } });
    expect(spoken.texts).toEqual(['12', 'For my grandmother']);
    expect(draw({ own: { pictures: ['a.jpg'] }, width: 330, height: 160 }).texts).toEqual(['12', 'days', alone.view.line]);
  });
});
