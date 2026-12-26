// @vitest-environment jsdom
/** The console wears the app's icons: Hevalo's own drawings from shared, the rest from the generated family. */
import { describe, expect, it } from 'vitest';
import { HEVALO_GLYPHS } from '@kurda/shared';
import { NAV } from '../navigation';
import { renderUi } from '../test/render';
import { Icon, type IconName } from './icons';
import { ICON_PATHS } from './icon-paths';

const drawn = (name: IconName, filled = false): string[] => {
  const { container, unmount } = renderUi(<Icon name={name} filled={filled} />);
  const paths = [...container.querySelectorAll('path')].map((p) => p.getAttribute('d') ?? '');
  unmount();
  return paths;
};

describe('Icon', () => {
  it('draws the app’s own glyph where Hevalo has one', () => {
    expect(drawn('home')).toEqual([...HEVALO_GLYPHS.home]);
    expect(drawn('flag')).toEqual([...HEVALO_GLYPHS.flag]);
  });

  it('fills the icon of the tab one is on, and leaves one without a filled drawing as it is', () => {
    expect(drawn('users', true)).toEqual([...ICON_PATHS['users-fill']]);
    expect(drawn('gear', true)).toEqual(drawn('gear'));
  });

  it('gives every page of the menu its own picture within a group', () => {
    for (const entry of NAV) expect(drawn(entry.icon).join('').length, entry.id).toBeGreaterThan(0);
    const repeats = NAV.filter((a) => NAV.some((b) => b.id !== a.id && b.group === a.group && b.icon === a.icon)).map((e) => `${e.id} ${e.icon}`);
    expect(repeats).toEqual([]);
  });
});
