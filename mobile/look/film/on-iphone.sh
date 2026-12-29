# How a simulated iPhone is filmed. It plays into the Mac's own sound, which is a pretended device that can be listened to.
device='BlackHole 2ch'
sound_on() { exec "$RUNNER_TEMP/listen" "$1" "$device"; }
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

# heard <name> <command that plays…>: how loud it arrives.
heard() {
  local name="$1" ear
  shift
  "$RUNNER_TEMP/listen" "$name.wav" "$device" >"$name.log" 2>&1 & ear=$!
  sleep 1
  "$@" >&2
  sleep 2
  kill -INT "$ear"
  wait "$ear" 2>/dev/null
  awk '/^loudest/ { loud = $2 } !/^loudest/ { print >"/dev/stderr" } END { print loud + 0 }' "$name.log"
}

# listens: gives the Mac the pretended device, and plays a sound to hear whether it arrives.
listens() {
  swiftc "$film/listen.swift" -o "$RUNNER_TEMP/listen" || return 1
  [ -d /Library/Audio/Plug-Ins/HAL/BlackHole2ch.driver ] || { brew install --cask blackhole-2ch && sudo killall coreaudiod; sleep 5; }
  "$RUNNER_TEMP/listen" use "$device" || return 1
  osascript -e 'set volume output volume 100' || true
  echo "The Mac is heard at $(heard heard afplay /System/Library/Sounds/Ping.aiff)"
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
    "$RUNNER_TEMP/listen" use "$device"
    for way in ambient playback; do
      loud=$(heard "phone-$way" limit 30 xcrun simctl spawn "$phone" "$PWD/heard" /System/Library/Sounds/Ping.aiff "$way")
      echo "$(date +%T) $try, $way: $loud"
      awk "BEGIN { exit !($loud > 0.01) }" && return 0
    done
  done
  return 1
}
