#!/usr/bin/env bash
# Starts an emulated Android phone for the walk with Hevalo on it, and leaves it running.
set -euo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"

tools="$ANDROID_HOME/cmdline-tools/latest/bin"
system='system-images;android-36;google_apis;x86_64'
{ yes 2>/dev/null || true; } | "$tools/sdkmanager" --install emulator platform-tools "$system" >sdk.log 2>&1 || { tail -20 sdk.log; exit 1; }
mkdir -p "$ANDROID_AVD_HOME"
echo no | "$tools/avdmanager" create avd --force --name Look --package "$system" --device pixel_7
# Its own keyboard on the screen, as a hand would see it, and room for the app and its pictures.
printf 'hw.keyboard=no\nhw.ramSize=4096\ndisk.dataPartition.size=6G\n' >>"$ANDROID_AVD_HOME/Look.avd/config.ini"

start_phone || { tail -40 "$RUNNER_TEMP/look-emulator.log"; exit 1; }
echo "$(date +%T) started"
limit 600 adb -s "$phone" install -r "$LOOK_APP"
on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 20
picture first-start.png
reports first-start
close_app
