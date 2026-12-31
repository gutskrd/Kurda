// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('./ThemeProvider', () => ({ useTheme: () => ({ colors: { accent: '#32D46B' } }) }));

import { StyleSheet } from 'react-native';
import { hintWay, OWN_WAY, ownWay, withOwnWay } from './ownWay';
import { ArabicScript, Text, TextInput } from './Text';

afterEach(cleanup);

const LEFT = { writingDirection: 'auto', textAlign: 'left' };
const RIGHT = { writingDirection: 'auto', textAlign: 'right' };

describe('the words of an empty field', () => {
  it('keep their own way where the field is written the other one, so that their dots stay at their end', () => {
    expect(hintWay('Schreib auf Kurdisch…', 'rtl')).toBe('\u2066Schreib auf Kurdisch…\u2069');
    expect(hintWay('بە کوردی بنووسە…', 'ltr')).toBe('\u2067بە کوردی بنووسە…\u2069');
    for (const [hint, field] of [['Write in Kurdish…', 'ltr'], ['بە کوردی بنووسە…', 'rtl'], ['Write…', undefined], ['بنووسە…', 'auto'], ['…', 'rtl']] as const) {
      expect(hintWay(hint, field)).toBe(hint);
    }
  });

  it('reach the phone that way from any field of the app', () => {
    render(<TextInput testID="field" placeholder="Schreib auf Kurdisch…" style={[{ fontSize: 17 }, { writingDirection: 'rtl' }]} />);
    expect(screen.getByTestId('field').getAttribute('placeholder')).toBe('\u2066Schreib auf Kurdisch…\u2069');
  });
});

describe('which way a person’s words are read', () => {
  it('is decided by the words in either app, and by the app only while there are none', () => {
    for (const rtlApp of [false, true]) {
      expect(ownWay('سڵاو، چۆنی؟', rtlApp)).toEqual(RIGHT);
      expect(ownWay('Silav, tu çawa yî?', rtlApp)).toEqual(LEFT);
      expect(ownWay('123 سڵاو', rtlApp)).toEqual(RIGHT);
    }
    expect(ownWay('', true)).toEqual({ writingDirection: 'rtl', textAlign: 'right' });
    expect(ownWay('12', false)).toEqual({ writingDirection: 'ltr', textAlign: 'left' });
  });

  it('is told to the phone where a name in other letters stands first', () => {
    expect(ownWay('@rojda سڵاو!', false)).toEqual({ writingDirection: 'rtl', textAlign: 'right' });
    expect(ownWay('@rojda silav!', true)).toEqual(LEFT);
  });

  it('takes the place of the mark, wherever that stands, and leaves every other style alone', () => {
    const plain = [{ color: 'red' }, [{ fontSize: 17 }]];
    expect(withOwnWay(plain, () => 'سڵاو', false)).toBe(plain);
    expect(StyleSheet.flatten(withOwnWay([{ textAlign: 'center' }, [OWN_WAY, { color: 'red' }]], () => 'سڵاو', false))).toEqual({ ...RIGHT, color: 'red' });
    expect(StyleSheet.flatten(withOwnWay([OWN_WAY, { textAlign: 'center' }], () => 'سڵاو', false))).toEqual({ writingDirection: 'auto', textAlign: 'center' });
  });

  it('holds for a field as it is written in and for the words once they are read', () => {
    const shown = (value: string, rtlApp: boolean) => (
      <ArabicScript.Provider value={rtlApp}>
        <TextInput testID="field" value={value} onChangeText={vi.fn()} style={OWN_WAY} />
        <Text testID="read" style={OWN_WAY}>
          {value}
        </Text>
      </ArabicScript.Provider>
    );
    const side = (id: string): string => getComputedStyle(screen.getByTestId(id)).textAlign;
    const { rerender } = render(shown('', true));
    expect(side('field')).toBe('right');
    rerender(shown('Silav', true));
    expect([side('field'), side('read')]).toEqual(['left', 'left']);
    rerender(shown('سڵاو', false));
    expect([side('field'), side('read')]).toEqual(['right', 'right']);
  });
});
