import { ACCENT } from '@kurda/shared';
import { expect, it } from 'vitest';

/** Node's own part, which this workspace's types do not describe: the plugin is read as the build reads it. */
const MODULE = 'node:module';
const { createRequire } = (await import(/* @vite-ignore */ MODULE)) as { createRequire(from: string): (path: string) => unknown };

interface Item {
  $: { name: string };
  _: string;
}
interface Styles {
  resources: { style: { $: { name: string; parent: string }; item: Item[] }[] };
}
const plugin = createRequire(import.meta.url)('../../plugins/withSystemColours.cjs') as { GREEN: Record<'light' | 'dark', string>; paint(styles: Styles): Styles };

it('draws Android’s own parts in the app’s two greens', () => {
  expect(plugin.GREEN).toEqual({ light: ACCENT.light.fill, dark: ACCENT.dark.fill });
});

it('puts them into the app’s theme once, beside what is there, and no yellow over a field the phone filled in', () => {
  const item = (name: string, value: string): Item => ({ $: { name }, _: value });
  const theme = { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [item('colorPrimary', '@color/colorPrimary'), item('android:statusBarColor', '@android:color/transparent')] };
  const styles = plugin.paint(plugin.paint({ resources: { style: [theme] } }));
  expect(styles.resources.style[0]!.item.map(({ $, _ }) => [$.name, _])).toEqual([
    ['colorPrimary', '@color/systemGreen'],
    ['android:statusBarColor', '@android:color/transparent'],
    ['colorAccent', '@color/systemGreen'],
    ['android:autofilledHighlight', '@android:color/transparent'],
  ]);
});
