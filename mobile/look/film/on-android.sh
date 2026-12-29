# How an emulated Android phone is filmed. It plays into a pretended loudspeaker of the machine's, which can be listened to.
sound_on() { exec parec -d film.monitor --rate=48000 --channels=2 --file-format=wav "$1"; }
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

# listens: makes the pretended loudspeaker, and plays a sound to hear whether it arrives.
listens() {
  command -v parec >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq pulseaudio pulseaudio-utils sox; }
  pulseaudio --check || pulseaudio --start --exit-idle-time=-1
  pactl load-module module-null-sink sink_name=film rate=48000
  pactl set-default-sink film
  timeout 4 parec -d film.monitor --rate=48000 --channels=2 --file-format=wav heard.wav &
  sleep 1
  sox -q -n -r 48000 -c 2 bell.wav synth 1 sine 880 vol 0.5
  paplay bell.wav
  # The listening ends by being stopped.
  wait $! || true
  sox heard.wav -n stat 2>&1 | grep -i 'maximum amplitude'
}
