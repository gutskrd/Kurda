#!/usr/bin/env bash
# Builds the phone app for an emulated Android phone: the release as people get it, for this machine's own kind of processor.
set -euo pipefail
cd "$(dirname "$0")/.."

npx expo prebuild --platform android --no-install
# The practice server has no certificate. Only this build may speak to one like it.
sed -i 's/<application /<application android:usesCleartextTraffic="true" /' android/app/src/main/AndroidManifest.xml
grep -q 'usesCleartextTraffic="true"' android/app/src/main/AndroidManifest.xml
# PROFILE=true: it writes down what its own code does, a file for every ten seconds (android-profile.sh).
if [ "${PROFILE:-}" = true ]; then
  started=android/app/src/main/java/app/hevalo/mobile/MainApplication.kt
  sed -i 's|^    loadReactNative(this)$|&\
    val watch = android.os.Handler(mainLooper)\
    com.facebook.hermes.instrumentation.HermesSamplingProfiler.enable()\
    watch.postDelayed(object : Runnable {\
      override fun run() {\
        Thread {\
          com.facebook.hermes.instrumentation.HermesSamplingProfiler.disable()\
          com.facebook.hermes.instrumentation.HermesSamplingProfiler.dumpSampledTraceToFile(java.io.File(getExternalFilesDir(null), "own-${System.currentTimeMillis() / 1000}.json").path)\
          com.facebook.hermes.instrumentation.HermesSamplingProfiler.enable()\
        }.start()\
        watch.postDelayed(this, 10000)\
      }\
    }, 10000)|' "$started"
  grep -q 'HermesSamplingProfiler.enable()' "$started"
fi
cd android
# WHOLE=true leaves nothing out of it (plugins/withSmallerAndroid.cjs).
whole=()
[ "${WHOLE:-}" = true ] && whole=(-Pandroid.enableMinifyInReleaseBuilds=false -Pandroid.enableShrinkResourcesInReleaseBuilds=false)
./gradlew app:assembleRelease "${whole[@]}" -PreactNativeArchitectures=x86_64 -Dorg.gradle.jvmargs=-Xmx4g --build-cache --console=plain --warning-mode=none
# The builder would stay behind with a third of the machine's memory, which the phone needs.
./gradlew --stop
mkdir -p "$(dirname "$LOOK_APP")"
cp app/build/outputs/apk/release/app-release.apk "$LOOK_APP"
# Which line of which file each step of that code came from.
if [ "${PROFILE:-}" = true ]; then cp app/build/generated/sourcemaps/react/release/index.android.bundle.map "$(dirname "$LOOK_APP")/"; fi
# What it weighs, part by part in kilobytes, so that a change to it is seen.
unzip -lv "$LOOK_APP" | awk '$4 ~ /%/ { part = $8; if (part ~ /\.dex$/) part = "code (dex)"; sub(/\/.*/, "", part); kb[part] += $3 / 1024 } END { for (p in kb) if (kb[p] > 50) printf "weighs %8d  %s\n", kb[p], p }' | sort -rn -k2
ls -l "$LOOK_APP" | awk '{ printf "weighs %8d  all\n", $5 / 1024 }'
# The heaviest pieces by name.
unzip -lv "$LOOK_APP" | awk '$4 ~ /%/ && $3 > 300000 { printf "weighs %8d  %s\n", $3 / 1024, $8 }' | sort -rn -k2 | head -n 24
