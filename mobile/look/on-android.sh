# What a walk asks of the phone, on an emulated Android phone. The same names stand in on-iphone.sh; both need limit.sh.
hevalo=app.hevalo.mobile
PATH="$ANDROID_HOME/platform-tools:$PATH"
find_phone() { limit 60 adb devices | sed -nE 's/^(emulator-[0-9]+)[[:space:]]+device$/\1/p' | head -1; }
on_phone() { limit 60 adb -s "$phone" shell "$@"; }
picture() { limit 60 adb -s "$phone" exec-out screencap -p >"$1"; }
close_app() { on_phone am force-stop "$hevalo"; }
# appearance <light|dark>
appearance() { on_phone cmd uimode night "$([ "$1" = dark ] && echo yes || echo no)"; }
# letters <usual|large>
letters() { on_phone settings put system font_scale "$([ "$1" = large ] && echo 2.0 || echo 1.0)"; }
# still <true|false>: "Remove animations", which Hevalo reads as it starts, so an open Hevalo is closed.
still() {
  on_phone settings put global transition_animation_scale "$([ "$1" = true ] && echo 0 || echo 1)"
  close_app
}
allow_microphone() { on_phone pm grant "$hevalo" android.permission.RECORD_AUDIO; }
# restless <flow>: whether it stands on a page that never stops moving, which this phone cannot be tapped through: the garden,
# the clouds of Hevalo+, the letters' window, the road and its lessons.
restless() { case "$1" in 03-* | 07-* | 11-* | 12-* | 16-* | 19-* | 26-* | 33-*) true ;; *) false ;; esac; }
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
  { limit 60 adb -s "$phone" logcat -b crash -d -t 200; limit 60 adb -s "$phone" logcat -d -t 400 '*:E'; } >"$1-phone.log" 2>&1
}
