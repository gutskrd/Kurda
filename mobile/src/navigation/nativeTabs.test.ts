import { describe, expect, it } from 'vitest';
import { nativeTabOptions, postTabOptions, tabOrder } from './nativeTabs';
import { POST_TAB, TABS, type TabName } from './tabs';
import { POST_ICON, TAB_ICONS, TAB_ICONS_RTL } from './tabIcons';
import { LOCALES, TRANSLATIONS } from '../i18n/translations';

const tab = (name: TabName) => TABS.find((t) => t.name === name)!;
const none = { messages: 0, gifts: 0 };

describe('the system tab bar', () => {
  it('lays the tabs out as the app’s own bar does, mirrored right to left', () => {
    expect(tabOrder(false).map((t) => t.name)).toEqual(['Home', 'Learn', 'Messages', 'Profile']);
    expect(tabOrder(true).map((t) => t.name)).toEqual(['Profile', 'Messages', 'Learn', 'Home']);
    // Never twice: a platform that mirrors the app mirrors its bar as well.
    expect(tabOrder(true, true).map((t) => t.name)).toEqual(['Home', 'Learn', 'Messages', 'Profile']);
    expect(TABS.map((t) => t.name)).toEqual(['Home', 'Learn', 'Messages', 'Profile']);
  });

  it('draws every tab with its own glyph, filled while it is the chosen one', () => {
    for (const t of TABS) {
      const icon = nativeTabOptions(t, t.name, none, false).tabBarIcon as (state: { focused: boolean }) => unknown;
      expect(icon({ focused: false })).toEqual({ type: 'image', source: TAB_ICONS[t.name].rest });
      expect(icon({ focused: true })).toEqual({ type: 'image', source: TAB_ICONS[t.name].chosen });
      expect(TAB_ICONS[t.name].rest).not.toBe(TAB_ICONS[t.name].chosen);
    }
  });

  it('turns the paper plane to the left in a right-to-left language, and no other tab', () => {
    for (const t of TABS) {
      const icon = nativeTabOptions(t, t.name, none, true).tabBarIcon as (state: { focused: boolean }) => { source: unknown };
      const drawn = t.name === 'Messages' ? TAB_ICONS_RTL.Messages! : TAB_ICONS[t.name];
      expect([icon({ focused: false }).source, icon({ focused: true }).source]).toEqual([drawn.rest, drawn.chosen]);
    }
    expect(TAB_ICONS_RTL.Messages!.rest).not.toBe(TAB_ICONS.Messages.rest);
  });

  it('names each tab with the label it is given', () => {
    expect(nativeTabOptions(tab('Learn'), 'Fêrbûn', none, false).title).toBe('Fêrbûn');
  });

  it('counts unread messages on Messages, up to 99+', () => {
    expect(nativeTabOptions(tab('Messages'), 'Peyam', { messages: 3, gifts: 0 }, false).tabBarBadge).toBe(3);
    expect(nativeTabOptions(tab('Messages'), 'Peyam', { messages: 99, gifts: 0 }, false).tabBarBadge).toBe(99);
    expect(nativeTabOptions(tab('Messages'), 'Peyam', { messages: 140, gifts: 0 }, false).tabBarBadge).toBe('99+');
    expect(nativeTabOptions(tab('Messages'), 'Peyam', none, false).tabBarBadge).toBeUndefined();
  });

  it('marks a gift to unwrap with a dot on Profile, and nothing on the other tabs', () => {
    const waiting = { messages: 0, gifts: 2 };
    expect(nativeTabOptions(tab('Profile'), 'Profîl', waiting, false).tabBarBadge).toBe('');
    expect(nativeTabOptions(tab('Profile'), 'Profîl', none, false).tabBarBadge).toBeUndefined();
    expect(nativeTabOptions(tab('Home'), 'Mal', { messages: 5, gifts: 2 }, false).tabBarBadge).toBeUndefined();
    expect(nativeTabOptions(tab('Learn'), 'Fêrbûn', { messages: 5, gifts: 2 }, false).tabBarBadge).toBeUndefined();
  });

  it('puts a “+” between the tabs that is never chosen, so pressing it opens the composer over the page you were on', () => {
    const options = postTabOptions('Biweşîne');
    expect(options.title).toBe('Biweşîne');
    expect(options.tabBarSelectionEnabled).toBe(false);
    expect((options.tabBarIcon as () => unknown)()).toEqual({ type: 'image', source: POST_ICON });
  });

  it('names the “+” in every language, apart from the four tabs', () => {
    expect(TRANSLATIONS.ku[POST_TAB.labelKey]).toBe('Biweşîne');
    for (const locale of LOCALES) {
      const word = TRANSLATIONS[locale][POST_TAB.labelKey];
      expect(word, locale).toBeTruthy();
      expect(TABS.map((t) => TRANSLATIONS[locale][t.labelKey]), locale).not.toContain(word);
    }
  });
});
