import { describe, expect, it } from 'vitest';
import { LOGO_GROUND, LOGO_MOODS } from '@kurda/shared';

/** Node's own parts, which this workspace's types do not describe: the test reads the plugin and the pictures it packs. */
const MODULE = 'node:module';
const FILES = 'node:fs';
const { createRequire } = (await import(/* @vite-ignore */ MODULE)) as { createRequire(from: string): (path: string) => unknown };
const { readFileSync } = (await import(/* @vite-ignore */ FILES)) as { readFileSync(path: string): Uint8Array };

interface Named {
  $: Record<string, string>;
  'intent-filter'?: { action?: Named[]; category?: Named[] }[];
}
interface Manifest {
  manifest: { application: (Named & { activity: Named[]; 'activity-alias'?: Named[] })[] };
}
const plugin = createRequire(import.meta.url)('../../plugins/withLogoIcons.cjs') as { NAMES: string[]; nameIcons(manifest: Manifest): Manifest };
const art = (file: string): Uint8Array => readFileSync(new URL(`../../assets/logo/icons/${file}`, import.meta.url).pathname);

const named = (name: string): Named => ({ $: { 'android:name': name } });
const MAIN = 'android.intent.action.MAIN';
const LAUNCHER = 'android.intent.category.LAUNCHER';
const manifest = (): Manifest => ({
  manifest: {
    application: [
      {
        $: { 'android:name': '.MainApplication', 'android:icon': '@mipmap/ic_launcher', 'android:roundIcon': '@mipmap/ic_launcher_round' },
        activity: [
          {
            ...named('.MainActivity'),
            'intent-filter': [
              { action: [named(MAIN)], category: [named(LAUNCHER)] },
              { action: [named('android.intent.action.VIEW')], category: [named('android.intent.category.BROWSABLE')] },
            ],
          },
        ],
      },
    ],
  },
});

describe('the icons packed for the home screen', () => {
  it('has a picture of every face for both phones, on the ground it has in the app', () => {
    expect(plugin.NAMES).toEqual(LOGO_MOODS);
    expect(JSON.parse(new TextDecoder().decode(art('grounds.json')))).toEqual(LOGO_GROUND);
    for (const mood of LOGO_MOODS) {
      const iphone = art(`${mood}.png`);
      const size = new DataView(iphone.buffer, iphone.byteOffset + 16, 8);
      expect([size.getUint32(0), size.getUint32(4)], mood).toEqual([1024, 1024]);
      for (const file of [`${mood}-layer.webp`, `${mood}-old.webp`]) expect(art(file).length, file).toBeLessThan(24 * 1024);
      expect(iphone.length, mood).toBeLessThan(180 * 1024);
    }
  });

  it('opens the app on Android under one name for each, only the usual one switched on, and links as before', () => {
    const app = plugin.nameIcons(plugin.nameIcons(manifest())).manifest.application[0]!;
    const names = app['activity-alias']!.map((a) => [a.$['android:name'], a.$['android:enabled'], a.$['android:icon']]);
    expect(names).toEqual([['.Logo', 'true', '@mipmap/ic_launcher'], ...LOGO_MOODS.map((m) => [`.Logo_${m}`, 'false', `@mipmap/logo_${m}`])]);
    for (const a of app['activity-alias']!) expect(a['intent-filter']![0]!.category![0]!.$['android:name']).toBe(LAUNCHER);
    expect(app.activity[0]!['intent-filter']).toHaveLength(1);
    expect(app.activity[0]!['intent-filter']![0]!.action![0]!.$['android:name']).toBe('android.intent.action.VIEW');
  });
});
