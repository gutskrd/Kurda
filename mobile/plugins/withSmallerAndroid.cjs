/**
 * An Android release carries the whole of every library it uses, of which it calls a part. The build is told to leave
 * out the code and pictures nothing asks for, which makes the app quicker to download and to open. It cannot see what is
 * looked up by its name while the app runs; what the libraries do not already name in rules of their own is named here.
 */
const { withAppBuildGradle, withDangerousMod, withGradleProperties } = require('expo/config-plugins');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const SETTINGS = { 'android.enableMinifyInReleaseBuilds': 'true', 'android.enableShrinkResourcesInReleaseBuilds': 'true' };

const PLAIN = 'getDefaultProguardFile("proguard-android.txt")';
const QUICKER = 'getDefaultProguardFile("proguard-android-optimize.txt")';

const MARK = '# Hevalo keeps (plugins/withSmallerAndroid.cjs)';
const KEPT = `${MARK}
# Names stay as they were written: the code is public, and a report of a crash can be read as it comes.
-dontobfuscate
-keepattributes SourceFile,LineNumberTable

# Drawing: its classes are called from outside of Java.
-keep class com.shopify.reactnative.skia.** { *; }
-keepclassmembers class com.facebook.react.views.view.ReactViewGroup { *** dispatchOverflowDraw(...); }
# What lies over the keyboard hands its touches on through this one.
-keepclassmembers class com.facebook.react.uimanager.JSPointerDispatcher { *** handleMotionEvent(...); }
-keepclassmembers class com.facebook.react.views.scroll.ReactNestedScrollView {
  *** getScrollEnabled();
  *** isScrollEnabled();
  *** mScrollEnabled;
}
# Cutting a picture to size.
-keepclassmembers class com.canhub.cropper.CropImageActivity {
  *** cropImageOptions;
  *** setCustomizations(...);
}
# Buying: only a real store shows whether something is missing here, so all of it stays.
-keep class dev.hyo.openiap.** { *; }
-keep class com.android.billingclient.** { *; }
`;

/** The settings with ours in them, each once. */
function askForLess(properties) {
  const others = properties.filter((p) => p.type !== 'property' || !(p.key in SETTINGS));
  return [...others, ...Object.entries(SETTINGS).map(([key, value]) => ({ type: 'property', key, value }))];
}

/** The build's file with the rules that also make what is left quicker. */
function makeQuicker(gradle) {
  if (gradle.includes(QUICKER)) return gradle;
  if (!gradle.includes(PLAIN)) throw new Error('plugins/withSmallerAndroid.cjs: the build no longer names its rules as it did');
  return gradle.replace(PLAIN, () => QUICKER);
}

/** The app's own rules with ours at the end; run again over its own work it changes nothing. */
const keep = (rules) => (rules.includes(MARK) ? rules : `${rules.trimEnd()}\n\n${KEPT}`);

module.exports = (config) => {
  let made = withGradleProperties(config, (cfg) => {
    cfg.modResults = askForLess(cfg.modResults);
    return cfg;
  });
  made = withAppBuildGradle(made, (cfg) => {
    cfg.modResults.contents = makeQuicker(cfg.modResults.contents);
    return cfg;
  });
  return withDangerousMod(made, [
    'android',
    (cfg) => {
      const file = join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      writeFileSync(file, keep(readFileSync(file, 'utf8')));
      return cfg;
    },
  ]);
};
Object.assign(module.exports, { askForLess, makeQuicker, keep });
