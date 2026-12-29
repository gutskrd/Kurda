# How a simulated iPhone is filmed. It plays into the Mac's own sound, which is a pretended device that can be listened to.
device='BlackHole 2ch'
sound_on() { exec sox -q -t coreaudio "$device" -c 2 -r 48000 -b 16 "$1"; }
sound_off() {
  kill -INT -- "-$2" 2>/dev/null
  wait "$2" 2>/dev/null
}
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

# phone_says <scene>: what the phone wrote down about the sounds it played.
phone_says() {
  limit 90 xcrun simctl spawn "$phone" log show --last 3m --info --style compact --predicate 'process == "Hevalo" AND (subsystem BEGINSWITH "com.apple.coreaudio" OR subsystem BEGINSWITH "com.apple.coremedia" OR subsystem BEGINSWITH "com.apple.avfaudio")' 2>/dev/null | tail -300 >"$1-phone.log"
}

# phone_heard: whether a sound played inside the phone reaches the Mac. A silent phone is given the Mac's own window, and
# after that a new start, before it is filmed.
phone_heard() {
  local sdk try way loud
  sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
  xcrun --sdk iphonesimulator swiftc -sdk "$sdk" -target "$(uname -m)-apple-ios18.0-simulator" "$film/heard.swift" -o "$PWD/heard" || return 1
  for try in 'as it is' 'with its window' 'started again'; do
    case "$try" in
      'with its window') open -a Simulator --args -CurrentDeviceUDID "$phone"; sleep 30 ;;
      'started again') limit 120 xcrun simctl shutdown "$phone"; limit 300 xcrun simctl bootstatus "$phone" -b; sleep 20
        limit 60 xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3 ;;
    esac
    SwitchAudioSource -c -t output
    for way in ambient playback; do
      sox -q -t coreaudio "$device" -c 2 -r 48000 -b 16 "phone-$way.wav" trim 0 6 2>/dev/null &
      sleep 1
      limit 30 xcrun simctl spawn "$phone" "$PWD/heard" /System/Library/Sounds/Ping.aiff "$way"
      wait $!
      loud=$(sox "phone-$way.wav" -n stat 2>&1 | awk '/Maximum amplitude/ { print $3 }')
      echo "$(date +%T) $try, $way: $loud"
      awk "BEGIN { exit !($loud > 0.01) }" && return 0
    done
  done
  return 1
}
