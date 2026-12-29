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
# Named here, because the program that makes a phone and the one that starts it do not look in the same place by themselves.
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
echo no | "$tools/avdmanager" create avd --force --name Look --package "$system" --device pixel_7
# Its own keyboard on the screen, as a hand would see it, and room for the app and its pictures.
printf 'hw.keyboard=no\nhw.ramSize=4096\ndisk.dataPartition.size=6G\n' >>"$ANDROID_AVD_HOME/Look.avd/config.ini"

start() {
  nohup "$ANDROID_HOME/emulator/emulator" -avd Look -no-window "$@" -no-boot-anim -no-snapshot -no-metrics \
    -gpu swiftshader_indirect -camera-back emulated -camera-front emulated >emulator.log 2>&1 </dev/null &
  emulator=$!
}
# LOOK_SOUND lists what it may play into while it is filmed, the first that works is taken; a walk needs no sound.
if [ -z "${LOOK_SOUND:-}" ]; then
  start -no-audio
else
  taken=
  for sound in $LOOK_SOUND; do
    start -audio "$sound"
    # It says so within a moment of starting when it cannot play there, and goes on without a sound.
    for _ in $(seq 40); do
      grep -qaE 'Could not init|Successfully initialized netsim' emulator.log && break
      sleep 1
    done
    if ! grep -a 'Could not init' emulator.log; then taken=$sound && break; fi
    kill "$emulator" && wait "$emulator" || true
    mv emulator.log "emulator-$sound.log"
  done
  [ -n "$taken" ] || exit 1
  echo "$taken" | tee sound.txt
fi
limit 300 adb wait-for-device || { tail -40 emulator.log; exit 1; }
for _ in $(seq 120); do
  [ "$(limit 20 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break
  sleep 3
done
phone=$(find_phone)
[ -n "$phone" ] || { tail -40 emulator.log; exit 1; }
echo "$(date +%T) started"
[ -z "${LOOK_SOUND:-}" ] || on_phone cmd media_session volume --stream 3 --set 15 || true

on_phone settings put global window_animation_scale 1
on_phone cmd overlay enable com.android.internal.systemui.navbar.gestural || true
on_phone settings put secure show_ime_with_hard_keyboard 1
on_phone settings put system screen_off_timeout 1800000
on_phone svc power stayon true
on_phone input keyevent 82
# "System UI isn't responding", which a busy machine brings up, would lie over Hevalo. A program that stops is in the phone's log.
on_phone settings put global hide_error_dialogs 1
# The same hour and a full battery in every picture.
on_phone settings put global sysui_demo_allowed 1
on_phone am broadcast -a com.android.systemui.demo -e command enter >/dev/null
on_phone am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941 >/dev/null
on_phone am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false >/dev/null
on_phone am broadcast -a com.android.systemui.demo -e command notifications -e visible false >/dev/null
appearance light

# The phone reaches the practice server and its pictures at its own address.
limit 30 adb -s "$phone" reverse tcp:3000 tcp:3000
limit 30 adb -s "$phone" reverse tcp:9455 tcp:9455
limit 600 adb -s "$phone" install -r "$LOOK_APP"
on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 20
picture first-start.png
reports first-start
close_app
