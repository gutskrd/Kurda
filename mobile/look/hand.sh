#!/usr/bin/env bash
# Starts the program on the phone that does the tapping, and leaves it running for every walk. Started by each walk
# itself it would cost minutes every time, and would not say why when it fails.
set -euo pipefail
. "$(dirname "$0")/limit.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(limit 60 xcrun simctl list devices booted | sed -nE 's/^ *Look \(([0-9A-F-]+)\).*/\1/p' | head -1)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

hand="$RUNNER_TEMP/hand"
mkdir -p "$hand"
unzip -oq "$HOME/maestro/lib/maestro-ios-driver.jar" 'driver-iPhoneSimulator/*' -d "$hand"
for app in "$hand"/driver-iPhoneSimulator/Debug-iphonesimulator/*.zip; do ditto -x -k "$app" "$(dirname "$app")"; done
plan="$hand/driver-iPhoneSimulator/maestro-driver-ios-config.xctestrun"
# It films the whole screen by default, which these machines cannot spare.
plutil -replace maestro-driver-iosUITests.PreferredScreenCaptureFormat -string screenshots "$plan"

ready() { curl -fsS -m 10 http://127.0.0.1:22087/status >/dev/null 2>&1; }

for try in 1 2 3; do
  echo "$(date +%T) try $try, load $(sysctl -n vm.loadavg)"
  TEST_RUNNER_PORT=22087 nohup xcodebuild test-without-building -xctestrun "$plan" -destination "id=$phone" \
    -derivedDataPath "$hand/try-$try" >"hand-$try.log" 2>&1 </dev/null &
  running=$!
  for _ in $(seq 84); do
    if ready; then echo "$(date +%T) ready"; exit 0; fi
    kill -0 "$running" 2>/dev/null || break
    sleep 5
  done
  echo "$(date +%T) not ready"
  tail -30 "hand-$try.log"
  limit 60 xcrun simctl spawn "$phone" launchctl list >"hand-$try-services.txt" || true
  limit 90 xcrun simctl spawn "$phone" log show --last 8m --style compact \
    --predicate 'process == "testmanagerd" OR process CONTAINS "xctrunner" OR process CONTAINS "iosUITests"' | tail -400 >"hand-$try-phone.txt" || true
  limit 60 xcrun simctl io "$phone" screenshot "hand-$try.png" || true
  kill "$running" 2>/dev/null || true
  sleep 10
  kill -KILL "$running" 2>/dev/null || true
done
exit 1
