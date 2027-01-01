// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
/* A stand-in that records what each text is drawn with, so the sizes are read as the phone receives them. */
const drawn = vi.hoisted(() => [] as Array<Record<string, unknown>>);
const phone = vi.hoisted(() => ({ OS: 'ios', fontScale: 1 }));
vi.mock('react-native', () => {
  const flatten = (style: unknown): unknown =>
    Array.isArray(style) ? Object.assign({}, ...style.map(flatten)) : ((style ?? undefined) as Record<string, unknown> | undefined);
  const host = (kind: string) => (props: Record<string, unknown>) => {
    drawn.push({ kind, ...props, style: flatten(props.style) });
    return props.children ?? null;
  };
  const PixelRatio = { getFontScale: () => phone.fontScale };
  return { Text: host('text'), TextInput: host('field'), StyleSheet: { flatten }, PixelRatio, Platform: phone, Animated: { createAnimatedComponent: (c: unknown) => c } };
});
vi.mock('./ThemeProvider', () => ({ useTheme: () => ({ colors: { accent: '#32D46B', textSecondary: '#B6C2C8' } }) }));
import { act, cleanup, render } from '@testing-library/react';
import { figureDigits } from '@kurda/shared';
import { ArabicScript, ARABIC, OwnDigits, Text, TextInput } from './Text';

afterEach(() => {
  cleanup();
  drawn.length = 0;
  phone.OS = 'ios';
  phone.fontScale = 1;
});

const arabic = (node: React.ReactNode) => render(<ArabicScript.Provider value>{node}</ArabicScript.Provider>);

type Drawn = { maxFontSizeMultiplier?: number; onTextLayout?: (e: { nativeEvent: { lines: Array<{ text: string }> } }) => void };
const lastDrawn = (): Drawn => drawn.at(-1) as Drawn;
const broken = (...lines: string[]): void => act(() => lastDrawn().onTextLayout?.({ nativeEvent: { lines: lines.map((text) => ({ text })) } }));

describe('long words in large letters', () => {
  it('stay whole: a text whose word the phone tore grows only as far as the word fits', () => {
    phone.fontScale = 2;
    const heard = vi.fn();
    const { rerender } = render(<Text onTextLayout={heard}>Einstellungen</Text>);
    expect(lastDrawn().maxFontSizeMultiplier).toBeUndefined();
    broken('Einstellung', 'en');
    const first = lastDrawn().maxFontSizeMultiplier!;
    expect(first).toBeLessThan(1.8);
    expect(first).toBeGreaterThan(1.6);
    // Still torn, since a phone's own letters may be a little wider: once more.
    broken('Einstellunge', 'n');
    expect(lastDrawn().maxFontSizeMultiplier).toBeLessThan(first);
    const settled = lastDrawn().maxFontSizeMultiplier;
    broken('Einstellungen');
    expect(lastDrawn().maxFontSizeMultiplier).toBe(settled);
    expect(heard).toHaveBeenCalledTimes(3);
    // Other words in the same place start from the reader's own size again.
    rerender(<Text onTextLayout={heard}>Abzeichen</Text>);
    expect(lastDrawn().maxFontSizeMultiplier).toBeUndefined();
  });

  it('never shrink under their written size, nor past the cap they were given', () => {
    phone.fontScale = 2;
    render(<Text maxFontSizeMultiplier={1.3}>Datenschutzerklärung</Text>);
    broken('Datens', 'chutze', 'rkläru', 'ng');
    expect(lastDrawn().maxFontSizeMultiplier).toBe(1);
  });

  it('cost nothing at the usual size, on one line, or where every word is short', () => {
    render(<Text>Einstellungen</Text>);
    expect(lastDrawn().onTextLayout).toBeUndefined();
    phone.fontScale = 2;
    render(<Text numberOfLines={1}>Einstellungen</Text>);
    expect(lastDrawn().onTextLayout).toBeUndefined();
    render(<Text>Ez li vir im</Text>);
    expect(lastDrawn().onTextLayout).toBeUndefined();
  });
});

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

describe('the colours of a field', () => {
  it('writes the words of an empty one in the quiet ink, or the page’s own', () => {
    render(<TextInput placeholder="Nav" />);
    render(<TextInput placeholder="Nav" placeholderTextColor="#5B4A2F" />);
    expect(drawn.map((field) => field.placeholderTextColor)).toEqual(['#B6C2C8', '#5B4A2F']);
  });

  it('leaves the words unmarked, since a phone knows no Kurdish', () => {
    render(<TextInput />);
    expect(drawn[0]!.spellCheck).toBe(false);
  });

  it('takes nothing more while what was typed is with the server, and keeps the keyboard by staying switched on', () => {
    const typed = vi.fn();
    const sent = vi.fn();
    type Field = { editable?: boolean; waiting?: boolean; onChangeText: (text: string) => void; onSubmitEditing: (e: never) => void };
    const field = (waiting: boolean) => <TextInput value="482913" waiting={waiting} onChangeText={typed} onSubmitEditing={sent} />;
    const { rerender } = render(field(true));
    const held = drawn.at(-1) as unknown as Field;
    held.onChangeText('4829133');
    held.onSubmitEditing(undefined as never);
    expect([typed, sent].map((heard) => heard.mock.calls.length)).toEqual([0, 0]);
    expect(held.editable).not.toBe(false);
    // The phone's own field has no such word.
    expect('waiting' in held).toBe(false);
    rerender(field(false));
    (drawn.at(-1) as unknown as Field).onChangeText('48291');
    expect(typed).toHaveBeenCalledWith('48291');
  });

  it('has a caret in the app’s green, or the colour of a page whose words stand on their own ground', () => {
    render(<TextInput />);
    render(<TextInput selectionColor="#F7F9FA" />);
    expect(drawn.map((field) => field.selectionColor)).toEqual(['#32D46B', '#F7F9FA']);
  });

  it('tells Android the caret apart from the marked words, which it would cover', () => {
    phone.OS = 'android';
    render(<TextInput />);
    render(<TextInput selectionColor="transparent" />);
    arabic(<TextInput selectionColor="#F7F9FA" cursorColor="#32D46B" />);
    expect(drawn.map(({ cursorColor, selectionHandleColor, selectionColor }) => [cursorColor, selectionHandleColor, selectionColor])).toEqual([
      ['#32D46B', '#32D46B', '#32D46B4d'],
      ['transparent', 'transparent', 'transparent'],
      ['#32D46B', '#F7F9FA', '#F7F9FA4d'],
    ]);
  });
});
