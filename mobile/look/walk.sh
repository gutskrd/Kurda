#!/usr/bin/env bash
# walk.sh <number…>: walks the app on the phone that phone.sh started through each flow asked for (flows/*.yaml). A flow
# that fails does not stop the rest, so one missing button still leaves the other pictures; it ends red when any failed.
set -uo pipefail
# Job control: each program in the background gets a group of its own, which can be stopped as one.
set -m
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(limit 60 xcrun simctl list devices booted | sed -nE 's/^ *Look \(([0-9A-F-]+)\).*/\1/p' | head -1)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

# within <seconds> <command…>: like limit, for a program that starts others. They are all stopped, by force if need be.
within() {
  "${@:2}" & local running=$!
  { sleep "$1"; kill -TERM -- "-$running"; sleep 10; kill -KILL -- "-$running"; } >/dev/null 2>&1 & local clock=$!
  wait "$running" 2>/dev/null; local result=$?
  kill -KILL -- "-$clock" 2>/dev/null
  return "$result"
}

# strip <folder>: one picture after another, for what moves under a finger. A film would starve these machines.
strip() {
  mkdir -p "$1"
  for number in $(seq -w 300); do
    limit 20 xcrun simctl io "$phone" screenshot --type=jpeg "$1/$number.jpg"
    sleep 0.3
  done
}

# reduce_motion <true|false>: the phone's own setting, which Hevalo reads as it starts, so an open Hevalo is closed.
reduce_motion() {
  limit 60 xcrun simctl spawn "$phone" defaults write com.apple.Accessibility ReduceMotionEnabled -bool "$1"
  limit 60 xcrun simctl terminate "$phone" app.hevalo.mobile >/dev/null 2>&1
}

failed=0
for number in "$@"; do
  for flow in "$look"/flows/"$number"*.yaml; do
    name=$(basename "$flow" .yaml)
    case "$name" in *dark*) limit 60 xcrun simctl ui "$phone" appearance dark ;; esac
    case "$name" in *large*) limit 60 xcrun simctl ui "$phone" content_size accessibility-large && reduce_motion true ;; esac
    # The welcome page never stops moving, which a small Mac cannot draw and tap at once, so it stands still while signing in.
    case "$name" in 01-*) reduce_motion true ;; esac
    echo "$(date +%T) $name"
    strip= left=
    case "$name" in 02-* | 05-* | 09-* | 10-* | 13-* | 14-* | 17-*) strip "$name" >/dev/null 2>&1 & strip=$! ;; esac
    # The program that taps is running already (hand.sh). It keeps its pictures in a folder of its own.
    kept=$(mktemp -d "$RUNNER_TEMP/walk.XXXXXX")
    within 420 maestro --device "$phone" test --no-reinstall-driver --test-output-dir "$kept" -e PASSWORD="$LOOK_PASSWORD" "$flow" >"$name.log" 2>&1 || {
      failed=1 left=1
      echo "failed: $name"
      tail -25 "$name.log"
      # What the phone told the tapping tool was on the screen, which is also what it tells a screen reader.
      node -e '
        const { readFileSync, writeFileSync } = require("node:fs");
        const seen = process.argv.slice(2).flatMap((f) => JSON.parse(readFileSync(f, "utf8"))).map((c) => c.metadata?.error && (c.metadata.hierarchy ?? c.metadata.error.hierarchyRoot)).filter(Boolean);
        if (seen.length) writeFileSync(process.argv[1], JSON.stringify(seen.at(-1), null, 1));
      ' "$name-seen.json" $(find "$kept" -name 'commands-*.json') 2>&1 | head -3
      # Why the app closed, when it did: the machine writes one report for each time, a little after.
      sleep 5
      find ~/Library/Logs/DiagnosticReports -name 'Hevalo*.ips' -exec mv {} . \; 2>/dev/null
      limit 60 xcrun simctl spawn "$phone" log show --last 3m --style compact --predicate 'process == "Hevalo" AND (messageType == error OR messageType == fault)' 2>/dev/null | tail -200 >"$name-phone.log"
    }
    find "$kept" -name '[0-9][0-9]-*.png' -exec cp {} . \;
    [ -n "$strip" ] && kill -KILL -- "-$strip" 2>/dev/null
    limit 60 xcrun simctl io "$phone" screenshot "$name-end.png" >/dev/null 2>&1
    # What a flow that failed left open, such as a question over the screen, would stand in the next one's way.
    [ -n "$left" ] && limit 60 xcrun simctl terminate "$phone" app.hevalo.mobile >/dev/null 2>&1
    case "$name" in 01-*) reduce_motion false ;; esac
    case "$name" in *large*) limit 60 xcrun simctl ui "$phone" content_size large && reduce_motion false ;; esac
  done
done
echo "$(date +%T) done"
exit "$failed"
