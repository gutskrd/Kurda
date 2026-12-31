#!/usr/bin/env bash
# Writes down which of the app's code a phone needs while Hevalo opens and its first pages are turned. A phone that is given
# such a list with the app has that code ready the first time, instead of learning it over days.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

# Only the phone's owner may read what it has learned. The way to the practice server is lost as the phone lets us in.
limit 60 adb -s "$phone" root
limit 60 adb wait-for-device
sleep 5
limit 30 adb -s "$phone" reverse tcp:3000 tcp:3000
limit 30 adb -s "$phone" reverse tcp:9455 tcp:9455

close_app
on_phone cmd package compile --reset "$hevalo"
for _ in 1 2 3; do
  on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 15
  # The home key, not a forced end, so that it writes down what it learned.
  on_phone input keyevent 3
  sleep 5
  close_app
done
for flow in 03-tabs 05-sheet; do
  within=$(mktemp -d "$RUNNER_TEMP/learn.XXXXXX")
  limit 300 maestro --device "$phone" test --test-output-dir "$within" -e PASSWORD="$LOOK_PASSWORD" "$look/flows/$flow.yaml" >"learn-$flow.log" 2>&1 || echo "failed: $flow"
done
on_phone 'kill -s USR1 $(pidof '"$hevalo"')'
sleep 5
on_phone cmd package dump-profiles --dump-classes-and-methods "$hevalo"
on_phone ls -l /data/misc/profman/
limit 120 adb -s "$phone" pull /data/misc/profman .
find profman -name "*$hevalo*" -size +0 -exec wc -l {} \; | grep . || { echo 'The phone wrote nothing down.'; exit 1; }
