#!/usr/bin/env bash
# walk.sh <number…>: walks the app on the phone that phone.sh started through each flow asked for (flows/*.yaml). A flow
# that fails does not stop the rest, so one missing button still leaves the other pictures; it ends red when any failed.
set -uo pipefail
# Job control: each program in the background gets a group of its own, which can be stopped as one.
set -m
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-${LOOK_PHONE:-iphone}.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

# within <seconds> <command…>: like limit, for a program that starts others. They are all stopped, by force if need be.
within() {
  "${@:2}" & local running=$!
  { sleep "$1"; kill -TERM -- "-$running"; sleep 10; kill -KILL -- "-$running"; } >/dev/null 2>&1 & local clock=$!
  wait "$running" 2>/dev/null; local result=$?
  kill -KILL -- "-$clock" 2>/dev/null
  return "$result"
}

# refused <line>: what the server has refused or could not do since that line of its log, whose entries each begin with a time.
refused() {
  tail -n "+$(($1 + 1))" "$RUNNER_TEMP/look-api.log" 2>/dev/null |
    awk '/^\[/ { if (bad) printf "%s", entry; entry = ""; bad = /WARN|ERROR|FATAL/ } { entry = entry $0 "\n" } /"statusCode": [45]/ { bad = 1 } END { if (bad) printf "%s", entry }' |
    head -c 60000
}

# walk <flow>: 1 when it did not go through, 2 when the emulated phone itself went away during it.
walk() {
  flow=$1
  name=$(basename "$flow" .yaml)
  case "$name" in *dark*) appearance dark ;; esac
  case "$name" in *large*) letters large && still true >/dev/null 2>&1 ;; esac
  # Home shows a post once, so before a walk that reads it, all of them are new again and Hevalo starts afresh.
  case "$name" in 09-* | 17-* | 18-* | 27-* | 40-*) limit 30 node "$look/unseen.mjs" && close_app >/dev/null 2>&1 ;; esac
  # The garden's asking is put there behind the app's back, so it reads the garden anew.
  # The tapping tool turns the phone's question for the microphone down before a walk can answer it.
  case "$name" in 28-* | 37-* | 41-* | 42-*) allow_microphone ;; esac
  case "$name" in 19-*) limit 30 node "$look/asks.mjs" && close_app >/dev/null 2>&1 ;; esac
  # A chapter is put online and the learner made a member behind the app's back, so it reads who they are anew.
  case "$name" in 30-* | 33-*) limit 30 node "$look/book.mjs" && close_app >/dev/null 2>&1 ;; esac
  # Somebody else's bird, out with a letter and waiting to be called.
  case "$name" in 26-*) limit 30 node "$look/letter.mjs" && close_app >/dev/null 2>&1 ;; esac
  # A lesson finished yesterday, for its line to be said from memory.
  case "$name" in 42-*) limit 30 node "$look/said.mjs" && close_app >/dev/null 2>&1 ;; esac
  # A friend's video, and the learner's right to record one, are put there behind the app's back too.
  case "$name" in 40-* | 41-*) limit 30 node "$look/video.mjs" && close_app >/dev/null 2>&1 ;; esac
  # A friend who draws on the same page as the learner, from before it is opened until it is posted.
  friend=
  case "$name" in 34-*) node "$look/friend.mjs" >"$name-friend.log" 2>&1 & friend=$! && sleep 5 ;; esac
  case "$name" in 45-*) reminders >/dev/null 2>&1 & friend=$! ;; esac
  # The welcome page never stops moving, which a small Mac cannot draw and tap at once, so it stands still while signing in.
  case "$name" in 01-*) still true >/dev/null 2>&1 ;; esac
  restless "$name" && still true >/dev/null 2>&1
  echo "$(date +%T) $name"
  strip= left= outcome=0
  case "$name" in 02-* | 05-* | 09-* | 10-* | 13-* | 14-* | 15-* | 17-* | 19-* | 25-* | 26-* | 30-* | 31-* | 34-* | 40-* | 41-* | 42-* | 44-* | 45-*) strip "$name" >/dev/null 2>&1 & strip=$! ;; esac
  before=$(wc -l <"$RUNNER_TEMP/look-api.log" 2>/dev/null || echo 0)
  # The program that taps keeps its pictures in a folder of its own.
  kept=$(mktemp -d "$RUNNER_TEMP/walk.XXXXXX")
  within 600 hand test --test-output-dir "$kept" -e PASSWORD="$LOOK_PASSWORD" "$flow" >"$name.log" 2>&1 && ended=well || ended=badly
  # A step counts as done once it is tapped, so Hevalo closing at the very last one has to be looked for.
  [ "$ended" = well ] && sleep 2 && { still_open || { ended=badly && echo 'Hevalo was no longer open at the end.' >>"$name.log"; }; }
  [ "$ended" = well ] || {
    outcome=1 left=1
    echo "failed: $name"
    tail -25 "$name.log"
    if [ -n "$(find_phone)" ]; then
      # What the phone tells the tapping tool is on the screen, which is also what it tells a screen reader.
      within 120 hand hierarchy --compact >"$name-seen.csv" 2>&1
      reports "$name"
    else
      echo "the phone went away in $name"
      outcome=2
      bring_back "$name"
      cat "$name-gone.txt"
    fi
    tail -n 400 "$RUNNER_TEMP/look-api.log" >"$name-server.log" 2>/dev/null
  }
  # A walk that ended well may still have shown that something was refused.
  refused "$before" >"$name-refused.txt"
  [ -s "$name-refused.txt" ] || rm -f "$name-refused.txt"
  find "$kept" -name '[0-9][0-9]-*.png' -exec cp {} . \;
  [ -n "$strip" ] && end_strip "$name" "$strip" >/dev/null 2>&1
  [ -n "$friend" ] && kill "$friend" 2>/dev/null
  picture "$name-end.png" >/dev/null 2>&1
  # What a flow that failed left open, such as a question over the screen, would stand in the next one's way.
  [ -n "$left" ] && close_app >/dev/null 2>&1
  case "$name" in 01-*) still false >/dev/null 2>&1 ;; esac
  restless "$name" && still false >/dev/null 2>&1
  case "$name" in *large*) letters usual && still false >/dev/null 2>&1 ;; esac
  return "$outcome"
}

failed=0
for number in "$@"; do
  for flow in "$look"/flows/"$number"*.yaml; do
    walk "$flow" && continue
    # A phone that went away says nothing of Hevalo, so the walk is taken once more on the one started again.
    [ $? = 2 ] && walk "$flow" && continue
    failed=1
  done
done
echo "$(date +%T) done"
exit "$failed"
