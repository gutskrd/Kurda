#!/usr/bin/env bash
# One run only: swipes Home's pages over and over, filmed, and keeps what the app says of where it stands.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }
on_phone logcat -G 8M
for round in 1 2 3 4 5 6; do
  limit 30 node "$look/unseen.mjs" && close_app
  on_phone logcat -c
  on_phone am start -a android.intent.action.VIEW -d hevalo://home "$hevalo" >/dev/null 2>&1
  sleep 20
  limit 120 adb -s "$phone" shell screenrecord --size 540x1200 --bit-rate 2000000 --time-limit 100 /sdcard/home.mp4 >/dev/null 2>&1 & film=$!
  for pair in 1 2 3 4; do
    # In every other round the phone is also asked what the app holds, as the speed test does.
    [ $((round % 2)) = 0 ] && on_phone dumpsys gfxinfo "$hevalo" reset >/dev/null
    two_posts
    [ $((round % 2)) = 0 ] && on_phone dumpsys gfxinfo "$hevalo" framestats >/dev/null && on_phone dumpsys meminfo "$hevalo" >/dev/null
    sleep 2
  done
  sleep 30
  picture "home-$round.png"
  on_phone pkill -INT screenrecord
  wait "$film" 2>/dev/null
  limit 60 adb -s "$phone" pull /sdcard/home.mp4 "home-$round.mp4" >/dev/null 2>&1
  on_phone logcat -d -v epoch >"home-$round.log"
  echo "round $round"
  grep -a HOMETRACE "home-$round.log" | sed -E 's/^ *([0-9.]+).*HOMETRACE/\1/' | sed "s/^/round $round: /"
done
exit 0
