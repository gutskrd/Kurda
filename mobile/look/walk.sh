#!/usr/bin/env bash
# walk.sh [number…]: walks the built app on a simulated iPhone through each flow asked for (flows/*.yaml), or all. A flow
# that fails does not stop the rest, so one missing button still leaves the other pictures; it ends red when any failed.
set -uo pipefail
# Job control: each program in the background gets a group of its own, which can be stopped as one.
set -m
look="$(cd "$(dirname "$0")" && pwd)"
flows=()
for number in "${@:-}"; do flows+=("$look"/flows/"$number"*.yaml); done
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"

# The phone of an earlier walk on this machine, still signed in, or a new one.
phone=$(xcrun simctl list devices booted | sed -nE 's/^ *Look \(([0-9A-F-]+)\).*/\1/p' | head -1)
if [ -z "$phone" ]; then
  # Its own keyboard on the screen, as a hand would see it.
  defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false
  phone=$(xcrun simctl create Look "iPhone 17")
  xcrun simctl boot "$phone"
  xcrun simctl bootstatus "$phone" -b >/dev/null
  xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
  xcrun simctl ui "$phone" appearance "${LOOK_APPEARANCE:-light}"
  xcrun simctl install "$phone" "$LOOK_APP"
fi

# within <seconds> <command…>: a flow that hangs is stopped, and the next one still runs.
within() {
  "${@:2}" & local running=$!
  { sleep "$1"; kill -TERM -- "-$running"; } 2>/dev/null & local clock=$!
  wait "$running"; local result=$?
  kill -- "-$clock" 2>/dev/null
  return "$result"
}

# strip <folder>: one picture after another, for what moves under a finger. A film would starve these machines.
strip() {
  mkdir -p "$1"
  for number in $(seq -w 400); do
    xcrun simctl io "$phone" screenshot --type=jpeg "$1/$number.jpg" >/dev/null 2>&1
    sleep 0.2
  done
}

failed=0
for flow in "${flows[@]}"; do
  name=$(basename "$flow" .yaml)
  case "$name" in *dark*) xcrun simctl ui "$phone" appearance dark ;; esac
  echo "$(date +%T) $name, $(df -h . | awk 'NR == 2 { print $4 }') of disk and $(memory_pressure -Q 2>/dev/null | awk '/free/ { print $NF }') of memory free"
  strip=
  case "$name" in 02-* | 05-* | 09-* | 10-*) strip "$name" & strip=$! ;; esac
  within 360 maestro --device "$phone" test -e PASSWORD="$LOOK_PASSWORD" "$flow" >"$name.log" 2>&1 || { failed=1; echo "failed: $name"; tail -25 "$name.log"; }
  [ -n "$strip" ] && kill -- "-$strip" 2>/dev/null
  xcrun simctl io "$phone" screenshot "$name-end.png" >/dev/null 2>&1
done
xcrun simctl spawn "$phone" log show --last 30m --style compact --predicate 'process == "Hevalo" AND messageType == fault' 2>/dev/null | tail -200 >faults.log
exit "$failed"
