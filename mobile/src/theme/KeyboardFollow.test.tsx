// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { View } from 'react-native';
import { moveKeyboard } from '../testing/keyboard';
import { KeyboardFollow } from './KeyboardFollow';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('../navigation/footRoom', () => ({ useFootRoomTaken: () => 0 }));

/** What the page's own box is drawn with. */
const box = (): CSSStyleDeclaration => screen.getByTestId('inside').parentElement!.style;
const move = (height: number, by?: 'itself' | 'finger'): void => act(() => moveKeyboard(height, by));

describe('a page that follows the keyboard', () => {
  afterEach(cleanup);

  it('gives up room at its foot, less what may go behind the keyboard, and takes it back', () => {
    render(
      <KeyboardFollow behind={22}>
        <View testID="inside" />
      </KeyboardFollow>,
    );
    move(322);
    expect(box().paddingBottom).toBe('300px');
    expect(box().transform).toBe('translateY(0px)');
    move(100, 'finger');
    expect(box().paddingBottom).toBe('78px');
    move(0);
    expect(box().paddingBottom).toBe('0px');
  });

  it('lifts a chat whole with the keyboard, and gives its list the room it has once all is still', () => {
    render(
      <KeyboardFollow newestBelow behind={22}>
        <View testID="inside" />
      </KeyboardFollow>,
    );
    move(322);
    expect(box().transform).toBe('translateY(-300px)');
    expect(box().paddingTop).toBe('300px');
    expect(box().paddingBottom).toBe('0px');
    move(0);
    expect(box().transform).toMatch(/translateY\(-?0px\)/);
    expect(box().paddingTop).toBe('0px');
  });
});
