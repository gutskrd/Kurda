import { describe, expect, it } from 'vitest';
import { card, heldCard, stackOptions } from './stackOptions';

/** The last of these pages, as the stack asks for its options. */
const on = (...names: string[]) => {
  const routes = names.map((name, i) => ({ key: `${name}-${i}`, name }));
  return { route: routes[routes.length - 1]!, navigation: { getState: () => ({ routes }) } };
};

describe('the options every stack shares', () => {
  it('slide a screen in, over the theme’s background, with no bar of the stack’s own', () => {
    expect(stackOptions(false, '#101010')).toMatchObject({ headerShown: false, animation: 'default', contentStyle: { backgroundColor: '#101010' } });
  });

  it('put a screen in place at once under Reduce Motion', () => {
    expect(stackOptions(true, '#fff').animation).toBe('none');
  });

  it('let the keyboard go with the screen it was typed in', () => {
    expect(stackOptions(false, '#fff').keyboardHandlingEnabled).toBe(true);
    expect(stackOptions(true, '#fff').keyboardHandlingEnabled).toBe(true);
  });
});

describe('a pushed page', () => {
  it('slides in and out as the system does, so a swipe back follows the finger', () => {
    expect(card(on('Tabs', 'Garden'))).toEqual({ presentation: 'card' });
    expect(card(on('Tabs', 'Settings', 'Devices'))).toEqual({ presentation: 'card' });
  });

  it('keeps its swipe to itself while a round is under way', () => {
    expect(heldCard(on('Tabs', 'Flight'))).toEqual({ presentation: 'card', gestureEnabled: false });
  });

  it('comes over a page that is itself over the app, never underneath it', () => {
    expect(card(on('Tabs', 'Plus', 'SettingsPage'))).toEqual({ presentation: 'fullScreenModal' });
    expect(card(on('Tabs', 'Plus', 'SettingsPage', 'Devices'))).toEqual({ presentation: 'fullScreenModal' });
    expect(heldCard(on('Tabs', 'Quests', 'Flight'))).toEqual({ presentation: 'fullScreenModal', gestureEnabled: false });
  });

  it('is not moved by a page opened later over it', () => {
    const { navigation } = on('Tabs', 'Garden', 'Plus');
    expect(card({ route: { key: 'Garden-1' }, navigation })).toEqual({ presentation: 'card' });
  });
});
