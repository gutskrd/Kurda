// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
/* A stand-in that records what each text is drawn with, so the sizes are read as the phone receives them. */
const drawn = vi.hoisted(() => [] as Array<Record<string, unknown>>);
vi.mock('react-native', () => {
  const flatten = (style: unknown): unknown =>
    Array.isArray(style) ? Object.assign({}, ...style.map(flatten)) : ((style ?? undefined) as Record<string, unknown> | undefined);
  const host = (kind: string) => (props: Record<string, unknown>) => {
    drawn.push({ kind, ...props, style: flatten(props.style) });
    return props.children ?? null;
  };
  const PixelRatio = { getFontScale: () => 1 };
  return { Text: host('text'), TextInput: host('field'), StyleSheet: { flatten }, PixelRatio, Animated: { createAnimatedComponent: (c: unknown) => c } };
});
import { cleanup, render } from '@testing-library/react';
import { figureDigits } from '@kurda/shared';
import { ArabicScript, ARABIC, OwnDigits, Text, TextInput } from './Text';

afterEach(() => {
  cleanup();
  drawn.length = 0;
});

const arabic = (node: React.ReactNode) => render(<ArabicScript.Provider value>{node}</ArabicScript.Provider>);

describe('the app’s text', () => {
  it('leaves Latin-script text exactly as written', () => {
    const style = { fontSize: 17, lineHeight: 22, letterSpacing: -0.2 };
    render(
      <Text style={style} maxFontSizeMultiplier={1.2}>
        Silav
      </Text>,
    );
    expect(drawn[0]).toMatchObject({ style, maxFontSizeMultiplier: 1.2 });
  });

  it('sets Arabic script larger, with taller lines and no letter spacing', () => {
    arabic(<Text style={[{ fontSize: 17 }, { lineHeight: 22, letterSpacing: -0.2 }]}>سڵاو</Text>);
    expect(drawn[0]!.style).toEqual({ fontSize: Math.round(17 * ARABIC.size), lineHeight: Math.round(22 * ARABIC.leading), letterSpacing: 0 });
  });

  it('never grows a word shrunk to fit past the share of its whole size it was given', () => {
    for (const whole of [17, 28]) {
      for (const share of [0.97, 0.925, 0.81]) {
        drawn.length = 0;
        arabic(<Text style={{ fontSize: whole * share }}>شوێنکەوتووان</Text>);
        const size = (drawn[0]!.style as { fontSize: number }).fontSize;
        expect(size).toBeLessThanOrEqual(Math.round(whole * ARABIC.size) * share);
        expect(size).toBeGreaterThan(whole * share);
      }
    }
  });

  it('keeps Latin words in an Arabic-script interface at their written size', () => {
    arabic(<Text style={{ fontSize: 17, lineHeight: 22 }}>{['Ji vir dest pê bike', '!']}</Text>);
    expect(drawn[0]!.style).toEqual({ fontSize: 17, lineHeight: 22 });
  });

  it('draws no line of a browser’s round the field being written in', () => {
    render(<TextInput style={{ fontSize: 17 }} />);
    arabic(<TextInput style={{ fontSize: 17 }} />);
    for (const field of drawn) expect(field.style).toMatchObject({ outlineWidth: 0, outlineStyle: 'solid' });
  });

  it('writes a number in the reader’s digits, and leaves what a person wrote alone', () => {
    const persian = (node: React.ReactNode) =>
      render(
        <ArabicScript.Provider value>
          <OwnDigits.Provider value={figureDigits('fa')}>{node}</OwnDigits.Provider>
        </ArabicScript.Provider>,
      );
    expect(persian(<Text>{12}</Text>).container.textContent).toBe('۱۲');
    cleanup();
    expect(
      persian(
        <Text>
          {3} / {10}
        </Text>,
      ).container.textContent,
    ).toBe('۳ / ۱۰');
    cleanup();
    expect(persian(<Text>rojin_12</Text>).container.textContent).toBe('rojin_12');
  });

  it('lets text inside text inherit the size its parent already grew to', () => {
    arabic(
      <Text style={{ fontSize: 17 }}>
        <Text style={{ fontWeight: '600' }}>هەڤاڵۆ</Text>
      </Text>,
    );
    expect(drawn[1]!.style).toEqual({ fontWeight: '600' });
  });

  it('grows a line in a box sized in points only with its letters, and lowers the box’s cap to match', () => {
    arabic(
      <Text style={{ fontSize: 17, lineHeight: 20 }} maxFontSizeMultiplier={1.2}>
        ٣
      </Text>,
    );
    expect(drawn[0]!.style).toMatchObject({ lineHeight: Math.round(20 * ARABIC.size) });
    expect(drawn[0]!.maxFontSizeMultiplier).toBeCloseTo(1.2 / ARABIC.size);
  });

  it('sizes what is typed in Arabic script as it sizes what is read', () => {
    arabic(<TextInput style={{ fontSize: 17 }} />);
    expect(drawn[0]).toMatchObject({ kind: 'field', style: { fontSize: Math.round(17 * ARABIC.size) } });
  });
});
