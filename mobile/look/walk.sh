#!/usr/bin/env bash
# walk.sh [number…]: walks the built app on a simulated iPhone and films each flow asked for (flows/*.yaml), or all. A flow
# that fails does not stop the rest, so one missing button still leaves the other pictures; the run ends red when any failed.
set -uo pipefail
# Job control, so a film can be told to stop: without it a program in the background never hears the signal.
set -m
look="$(cd "$(dirname "$0")" && pwd)"
flows=()
for number in "${@:-}"; do flows+=("$look"/flows/"$number"*.yaml); done
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"

# The phone's own keyboard on the screen, as a hand would see it.
defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false
phone=$(xcrun simctl create Look "iPhone 17")
xcrun simctl boot "$phone"
xcrun simctl bootstatus "$phone" -b >/dev/null
xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
xcrun simctl ui "$phone" appearance "${LOOK_APPEARANCE:-light}"
xcrun simctl install "$phone" "$LOOK_APP"

# within <seconds> <command…>: a flow that hangs is stopped, and the next one still runs.
within() {
  "${@:2}" & local running=$!
  { sleep "$1"; kill -TERM -- "-$running"; } 2>/dev/null & local clock=$!
  wait "$running"; local result=$?
  kill -- "-$clock" 2>/dev/null
  return "$result"
}

failed=0
for flow in "${flows[@]}"; do
  name=$(basename "$flow" .yaml)
  case "$name" in *dark*) xcrun simctl ui "$phone" appearance dark ;; esac
  xcrun simctl io "$phone" recordVideo --codec h264 --force "$name.mp4" >/dev/null 2>&1 &
  film=$!
  echo "$(date +%T) $name, $(df -h . | awk 'NR == 2 { print $4 }') of disk and $(memory_pressure -Q 2>/dev/null | awk '/free/ { print $NF }') of memory free"
  within 240 maestro --device "$phone" test -e PASSWORD="$LOOK_PASSWORD" "$flow" >"$name.log" 2>&1 || { failed=1; echo "failed: $name"; tail -25 "$name.log"; }
  xcrun simctl io "$phone" screenshot "$name-end.png" >/dev/null 2>&1
  kill -INT "$film"
  { sleep 20; kill -KILL "$film"; } 2>/dev/null & clock=$!
  wait "$film"
  kill -- "-$clock" 2>/dev/null
done
xcrun simctl spawn "$phone" log show --last 30m --style compact --predicate 'process == "Hevalo" AND messageType == fault' 2>/dev/null | tail -200 >faults.log
exit "$failed"
