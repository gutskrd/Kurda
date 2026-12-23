#!/usr/bin/env bash
# Walks the built app on a simulated iPhone and films every flow (flows/*.yaml). A flow that fails does not stop the
# rest, so one missing button still leaves the other pictures; the run ends red when any failed.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"

phone=$(xcrun simctl create Look "iPhone 17")
xcrun simctl boot "$phone"
xcrun simctl bootstatus "$phone" -b >/dev/null
xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
xcrun simctl ui "$phone" appearance "${LOOK_APPEARANCE:-light}"
xcrun simctl install "$phone" "$LOOK_APP"

failed=0
for flow in "$look"/flows/*.yaml; do
  name=$(basename "$flow" .yaml)
  xcrun simctl io "$phone" recordVideo --codec h264 --force "$name.mp4" >/dev/null 2>&1 &
  film=$!
  maestro --device "$phone" test -e PASSWORD="$LOOK_PASSWORD" "$flow" >"$name.log" 2>&1 || { failed=1; echo "failed: $name"; tail -25 "$name.log"; }
  xcrun simctl io "$phone" screenshot "$name-end.png" >/dev/null 2>&1
  kill -INT "$film" && wait "$film"
done
xcrun simctl spawn "$phone" log show --last 30m --style compact --predicate 'process == "Hevalo" AND messageType == fault' 2>/dev/null | tail -200 >faults.log
exit "$failed"
