# How an emulated Android phone is filmed. Its machine has no loudspeaker it can use, so it is heard from inside (Hear.java).
# sound_on <file.wav> [bell]
sound_on() { exec adb -s "$phone" shell "rm -f $kept_in/film.wav*; CLASSPATH=$kept_in/Hear.jar app_process / Hear $kept_in/film.wav ${2:-}"; }
sound_off() {
  on_phone touch "$kept_in/film.wav.stop"
  for _ in $(seq 50); do kill -0 "$2" 2>/dev/null || break; sleep 0.2; done
  kill "$2" 2>/dev/null
  wait "$2" 2>/dev/null
  limit 120 adb -s "$phone" pull "$kept_in/film.wav" "$1.wav"
}
picture_on() { exec adb -s "$phone" shell screenrecord --bit-rate 12000000 --time-limit 0 /sdcard/film.mp4; }
picture_runs() { sleep 1; }
# The valley behind a lesson and the garden never stop moving, and this phone cannot be tapped through while they do.
restless() { case "$1" in lesson | garden) true ;; *) false ;; esac; }
picture_off() {
  on_phone pkill -INT screenrecord
  wait "$2" 2>/dev/null
  limit 120 adb -s "$phone" pull /sdcard/film.mp4 "$1.mp4"
  on_phone rm -f /sdcard/film.mp4
}

# phone_heard: gives the phone the program that listens, and plays a bell to hear whether it works.
phone_heard() {
  give_program "$film/Hear.java" || return 1
  on_phone cmd media_session volume --stream 3 --set 15
  (sound_on bell.wav bell) >bell.log 2>&1 &
  sleep 5
  sound_off bell "$!"
  cat bell.log
  awk '/^loudest/ { heard = $2 > 0.01 } END { exit !heard }' bell.log
}

# phone_says <scene>: what the phone wrote down about the sounds it played, and its clock between two looks at this machine's.
phone_says() {
  on_phone dumpsys audio 2>/dev/null | grep -aE 'player|volume|stream' | tail -200 >"$1-phone.log"
  echo "$(date +%s%3N) $(on_phone 'echo $EPOCHREALTIME') $(date +%s%3N)" >"$1-clock.txt"
}
