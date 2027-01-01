# What a walk asks of the phone, on an emulated Android phone. The same names stand in on-iphone.sh; both need limit.sh.
hevalo=app.hevalo.mobile
PATH="$ANDROID_HOME/platform-tools:$PATH"
find_phone() { limit 60 adb devices | sed -nE 's/^(emulator-[0-9]+)[[:space:]]+device$/\1/p' | head -1; }
on_phone() { limit 60 adb -s "$phone" shell "$@"; }
# Named here, because the program that makes a phone and the one that starts it do not look in the same place by themselves.
export ANDROID_AVD_HOME="$HOME/.android/avd"
# start_phone: starts the phone android-phone.sh made, with whatever is on it, ready to be walked, and names it in $phone.
start_phone() {
  # Drawn the older way: it now and then ends the phone, which bring_back starts again, while the newer way is so slow that swipes are lost.
  nohup bash -c '"$@"; echo "The emulated phone ended with $?"' phone "$ANDROID_HOME/emulator/emulator" -avd Look -no-window -no-audio -no-boot-anim -no-snapshot -no-metrics \
    -gpu swiftshader_indirect -camera-back emulated -camera-front emulated >>"$RUNNER_TEMP/look-emulator.log" 2>&1 </dev/null &
  limit 300 adb wait-for-device || return 1
  for _ in $(seq 120); do
    [ "$(limit 20 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break
    sleep 3
  done
  phone=$(find_phone)
  [ -n "$phone" ] || return 1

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
  limit 30 adb -s "$phone" reverse tcp:3000 tcp:3000 &&
    limit 30 adb -s "$phone" reverse tcp:9455 tcp:9455
}
# bring_back <flow>: the emulated phone itself went away during a flow. Keeps what it and the machine said, and starts it again.
bring_back() {
  { tail -n 60 "$RUNNER_TEMP/look-emulator.log"; sudo -n dmesg | tail -n 40; free -m; ps -eo rss,etime,comm --sort=-rss | head -12; } >"$1-gone.txt" 2>&1
  pkill -KILL -f 'qemu-system.*Look'
  sleep 3
  start_phone
}
# flick <x> <from y> <to y> <ms> [times] [pause in ms] [sway]: a finger that does not wait for the app, as no real one does (Flick.java).
finger() { on_phone ls "$kept_in/Flick.jar" || give_program "$look/Flick.java"; }
flick() { on_phone "CLASSPATH=$kept_in/Flick.jar app_process / Flick $*"; }
# two_posts: two posts further on Home. all_tabs: each of the five tabs once; the places are those of the phone android-phone.sh makes.
two_posts() { flick 540 1700 500 220 2 2000; }
all_tabs() { for across in 352 563 783 994 133; do on_phone input tap "$across" 2235; sleep 3; done; }
picture() { limit 60 adb -s "$phone" exec-out screencap -p >"$1"; }
close_app() { on_phone am force-stop "$hevalo"; }
still_open() { on_phone pidof "$hevalo" >/dev/null; }
# appearance <light|dark>
appearance() { on_phone cmd uimode night "$([ "$1" = dark ] && echo yes || echo no)"; }
# letters <usual|large>
letters() { on_phone settings put system font_scale "$([ "$1" = large ] && echo 2.0 || echo 1.0)"; }
# still <true|false>: "Remove animations", which Hevalo reads as it starts, so an open Hevalo is closed.
still() {
  on_phone settings put global transition_animation_scale "$([ "$1" = true ] && echo 0 || echo 1)"
  close_app
}
# give_program <file.java>: builds a program and puts it on the phone, for the shell there to start; it may do more than an app.
kept_in=/data/local/tmp
give_program() {
  local name jar d8 made
  name=$(basename "$1" .java)
  jar=$(ls -d "$ANDROID_HOME"/platforms/android-*/android.jar | sort -V | tail -n 1)
  d8=$(ls -d "$ANDROID_HOME"/build-tools/*/d8 | sort -V | tail -n 1)
  made=$(mktemp -d "$RUNNER_TEMP/program.XXXXXX")
  javac -nowarn --release 11 -cp "$jar" -d "$made" "$1" &&
    "$d8" --min-api 31 --lib "$jar" --output "$made" "$made"/*.class &&
    jar cf "$made/$name.jar" -C "$made" classes.dex &&
    limit 60 adb -s "$phone" push "$made/$name.jar" "$kept_in/$name.jar"
}
# allow_microphone: and for the next minutes somebody speaks into it, since this phone's machine has none (Speak.java).
allow_microphone() {
  local app
  on_phone pm grant "$hevalo" android.permission.RECORD_AUDIO
  app=$(on_phone pm list packages -U "$hevalo" | sed -nE 's/.*uid:([0-9]+).*/\1/p' | head -1)
  on_phone "pkill -f '[S]peak '"
  { on_phone ls "$kept_in/Speak.jar" || give_program "$look/Speak.java"; } >>speak.log 2>&1
  limit 660 adb -s "$phone" shell "CLASSPATH=$kept_in/Speak.jar exec app_process / Speak $app 600" >>speak.log 2>&1 &
  sleep 8
}
# restless <flow>: whether it stands on a page that never stops moving, which this phone cannot be tapped through: the garden,
# the clouds of Hevalo+, the letters' window, the road and its lessons.
restless() { case "$1" in 03-* | 07-* | 11-* | 12-* | 16-* | 19-* | 26-* | 33-* | 42-*) true ;; *) false ;; esac; }
hand() { maestro --device "$phone" "$@"; }

# strip <name>: a small film, for what moves under a finger.
strip() { limit 200 adb -s "$phone" shell screenrecord --size 540x1200 --bit-rate 3000000 --time-limit 180 /sdcard/strip.mp4; }
end_strip() {
  on_phone pkill -INT screenrecord
  wait "$2" 2>/dev/null
  limit 60 adb -s "$phone" pull /sdcard/strip.mp4 "$1.mp4"
}

# reports <flow>: what the phone wrote down as the app failed or closed.
reports() {
  { limit 60 adb -s "$phone" logcat -b crash -d -t 200; limit 60 adb -s "$phone" logcat -d -t 400 'System.err:W' 'ReactNativeJS:I' '*:E'; } >"$1-phone.log" 2>&1
}
