/**
 * The other icons the app can wear on the home screen (assets/logo/icons, drawn by scripts/generate-logo-moods.mjs), packed
 * into both apps for modules/hevalo-icon to put on.
 *
 * iPhone: one icon set each beside the app's own in its asset catalogue, and the build told to take them all in.
 * Android: the app is opened under a name of its own for each icon, `<package>.Logo` for the usual one and
 * `<package>.Logo_newroz` and so on for the others, of which only the usual one starts switched on. The activity itself
 * gives up its place among the phone's apps to them.
 */
const fs = require('node:fs');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const ART = path.join(__dirname, '..', 'assets', 'logo', 'icons');
const GROUNDS = JSON.parse(fs.readFileSync(path.join(ART, 'grounds.json'), 'utf8'));
const NAMES = Object.keys(GROUNDS);

const write = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

const withIphoneIcons = (config) =>
  withDangerousMod(config, [
    'ios',
    (cfg) => {
      const catalogue = path.join(cfg.modRequest.platformProjectRoot, cfg.modRequest.projectName, 'Images.xcassets');
      for (const name of NAMES) {
        const set = path.join(catalogue, `${name}.appiconset`);
        write(path.join(set, 'icon.png'), fs.readFileSync(path.join(ART, `${name}.png`)));
        const images = [{ filename: 'icon.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }];
        write(path.join(set, 'Contents.json'), `${JSON.stringify({ images, info: { author: 'expo', version: 1 } }, null, 2)}\n`);
      }
      return cfg;
    },
  ]);

/** Whether a build configuration is the app's own, not its widgets'. */
const isApp = (settings, bundle) => String(settings.PRODUCT_BUNDLE_IDENTIFIER ?? '').replace(/"/g, '') === bundle;

const withIphoneBuild = (config) =>
  withXcodeProject(config, (cfg) => {
    for (const { buildSettings } of Object.values(cfg.modResults.pbxXCBuildConfigurationSection())) {
      if (buildSettings && isApp(buildSettings, cfg.ios.bundleIdentifier)) buildSettings.ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS = 'YES';
    }
    return cfg;
  });

const withAndroidPictures = (config) =>
  withDangerousMod(config, [
    'android',
    (cfg) => {
      const res = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res');
      const colours = NAMES.map((name) => `  <color name="logo_${name}">${GROUNDS[name]}</color>`);
      write(path.join(res, 'values', 'logo_icons.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${colours.join('\n')}\n</resources>\n`);
      for (const name of NAMES) {
        write(path.join(res, 'mipmap-xxxhdpi', `logo_${name}_layer.webp`), fs.readFileSync(path.join(ART, `${name}-layer.webp`)));
        write(path.join(res, 'mipmap-xxxhdpi', `logo_${name}.webp`), fs.readFileSync(path.join(ART, `${name}-old.webp`)));
        // In the phone's own colours every one of them is the usual mark.
        const layers = [['background', `@color/logo_${name}`], ['foreground', `@mipmap/logo_${name}_layer`], ['monochrome', '@mipmap/ic_launcher_monochrome']];
        const drawn = layers.map(([layer, art]) => `  <${layer} android:drawable="${art}"/>`).join('\n');
        write(
          path.join(res, 'mipmap-anydpi-v26', `logo_${name}.xml`),
          `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n${drawn}\n</adaptive-icon>\n`,
        );
      }
      return cfg;
    },
  ]);

const LAUNCHER = 'android.intent.category.LAUNCHER';
const opensApp = (filter) => (filter.category ?? []).some((c) => c.$['android:name'] === LAUNCHER);

/** The manifest with a name for each icon; run again over its own work it changes nothing. */
function nameIcons(manifest) {
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const main = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  const target = main.$['android:name'];
  const alias = (name) => ({
    $: {
      'android:name': name ? `.Logo_${name}` : '.Logo',
      'android:targetActivity': target,
      'android:enabled': name ? 'false' : 'true',
      'android:exported': 'true',
      'android:icon': name ? `@mipmap/logo_${name}` : app.$['android:icon'],
      'android:roundIcon': name ? `@mipmap/logo_${name}` : (app.$['android:roundIcon'] ?? app.$['android:icon']),
    },
    'intent-filter': [{ action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }], category: [{ $: { 'android:name': LAUNCHER } }] }],
  });
  main['intent-filter'] = (main['intent-filter'] ?? []).filter((filter) => !opensApp(filter));
  const others = (app['activity-alias'] ?? []).filter((a) => !/^\.Logo(_|$)/.test(a.$['android:name']));
  app['activity-alias'] = [...others, alias(null), ...NAMES.map(alias)];
  return manifest;
}

const withAndroidNames = (config) =>
  withAndroidManifest(config, (cfg) => {
    cfg.modResults = nameIcons(cfg.modResults);
    return cfg;
  });

module.exports = (config) => withAndroidNames(withAndroidPictures(withIphoneBuild(withIphoneIcons(config))));
module.exports.nameIcons = nameIcons;
module.exports.NAMES = NAMES;
