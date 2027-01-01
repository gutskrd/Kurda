#!/usr/bin/env bash
# One run only: eight swipes on Home, in turns with the phone's own swipe and with the steady finger, and how many pages each turned.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }
finger
on_phone logcat -G 8M
waiting() { for _ in 1 2; do on_phone input swipe 540 1700 540 500 220; sleep 2; done; }
for round in 1 2 3 4 5 6 7 8; do
  hand=two_posts
  [ $((round % 4)) -lt 2 ] && hand=waiting
  limit 30 node "$look/unseen.mjs" && close_app
  on_phone logcat -c
  on_phone am start -a android.intent.action.VIEW -d hevalo://home "$hevalo" >/dev/null 2>&1
  sleep 20
  for pair in 1 2 3 4; do "$hand"; sleep 1; done
  sleep 3
  picture "home-$round-$hand.png"
  on_phone logcat -d -v epoch >"home-$round.log"
  echo "round $round, $hand: $(grep -ac 'HOMETRACE page' "home-$round.log") pages turned of 8; $(grep -a 'HOMETRACE page' "home-$round.log" | sed -E 's/.*page ([0-9]+) to ([0-9]+).*/\1-\2/' | tr '\n' ' ')"
done
exit 0
