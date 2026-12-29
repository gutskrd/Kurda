# How a simulated iPhone is filmed. It plays into the Mac's own sound, which is a pretended device that can be listened to.
device='BlackHole 2ch'
sound_on() { exec sox -q -t coreaudio "$device" -c 2 -r 48000 -b 16 "$1"; }
picture_on() { exec xcrun simctl io "$phone" recordVideo --codec=h264 --force "$1.mp4"; }
# It says so once the first picture is in.
picture_runs() { for _ in $(seq 100); do grep -q 'Recording started' "$1-picture.log" 2>/dev/null && return; sleep 0.1; done; }
picture_off() {
  kill -INT -- "-$2" 2>/dev/null
  wait "$2" 2>/dev/null
}

# listens: gives the Mac the pretended device, and plays a sound to hear whether it arrives.
listens() {
  command -v sox >/dev/null || brew install sox
  command -v SwitchAudioSource >/dev/null || brew install switchaudio-osx
  SwitchAudioSource -a | grep -q "$device" || { brew install --cask blackhole-2ch && sudo killall coreaudiod; sleep 5; }
  SwitchAudioSource -t output -s "$device" && SwitchAudioSource -t system -s "$device" && SwitchAudioSource -t input -s "$device"
  osascript -e 'set volume output volume 100' || true
  sox -q -t coreaudio "$device" -c 2 -r 48000 -b 16 heard.wav trim 0 5 &
  sleep 1
  afplay /System/Library/Sounds/Ping.aiff
  wait $!
  sox heard.wav -n stat 2>&1 | grep -i 'maximum amplitude'
}
