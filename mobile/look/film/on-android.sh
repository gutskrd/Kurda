# How an emulated Android phone is filmed. It plays into a pretended loudspeaker of the machine's, which can be listened to,
# or else into a file that only grows while something plays: then how long that is every tenth of a second says when it did.
sound_on() {
  if [ "$(cat "$LOOK_OUT/phone/sound.txt")" = wav ]; then
    while sleep 0.1; do echo "$(date +%s%3N) $(stat -c %s "$QEMU_WAV_PATH")"; done >"${1%.wav}-grew.txt"
  fi
  exec parec -d film.monitor --rate=48000 --channels=2 --file-format=wav "$1"; }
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
  command -v parec >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq pulseaudio pulseaudio-utils sox libpulse-dev libasound2-dev libasound2-plugins; }
  # The phone's program looks for the loudspeaker at this place alone, and plays to nobody without a word when it is empty.
  export XDG_RUNTIME_DIR="$HOME/film-sound"
  export PULSE_SERVER="unix:$XDG_RUNTIME_DIR/pulse/native"
  export QEMU_PA_SERVER="$PULSE_SERVER"
  export QEMU_WAV_PATH="$LOOK_OUT/phone.wav"
  install -d -m 700 "$XDG_RUNTIME_DIR"
  printf 'pcm.!default { type pulse }\nctl.!default { type pulse }\n' >"$HOME/.asoundrc"
  printf '%s\n' "XDG_RUNTIME_DIR=$XDG_RUNTIME_DIR" "PULSE_SERVER=$PULSE_SERVER" "QEMU_PA_SERVER=$QEMU_PA_SERVER" "QEMU_WAV_PATH=$QEMU_WAV_PATH" >>"${GITHUB_ENV:-/dev/null}"
  env -u PULSE_SERVER pulseaudio --start --exit-idle-time=-1
  ls -l "$XDG_RUNTIME_DIR/pulse"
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

# phone_says <scene>: what the phone wrote down about the sounds it played.
phone_says() { on_phone dumpsys audio 2>/dev/null | grep -aE 'player|volume|stream' | tail -200 >"$1-phone.log"; }
