#!/usr/bin/env bash
# android-profile.sh [walked]: opens Hevalo five times on the emulated phone, from a server as far away as the real one, and
# keeps what its own code did meanwhile as profile-<n>.json, with the map that names the file and line of each step. Every
# opening is traced by the phone as well (traced.pbtxt), which shows what the rest of the phone was busy with. Last it goes
# through eight posts and all five tabs while the phone notes who asked for the memory it holds (held.pftrace). After a walk,
# `walked` fetches what it wrote down on the way, ten seconds to a file named by when they ended. Needs a build made with
# PROFILE=true. Writing it all down makes the phone slower: what counts is which part is the larger, not its seconds.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }
kept="/sdcard/Android/data/$hevalo/files"
if [ "${1:-}" = walked ]; then
  mkdir -p walked
  limit 300 adb -s "$phone" pull "$kept/." walked >/dev/null
  ls walked | wc -l
  exit
fi
cp "$(dirname "$LOOK_APP")/index.android.bundle.map" .

node "$look/far.mjs" 3001 3000 110 & between=$!
limit 30 adb -s "$phone" reverse tcp:3000 tcp:3001 >/dev/null
on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 20
for n in 1 2 3 4 5; do
  # As people leave it, which is when it writes down what the next opening starts with.
  on_phone input keyevent 3
  sleep 2
  close_app
  on_phone "rm -f $kept/own-*.json"
  limit 90 adb -s "$phone" shell perfetto -c - --txt -o /data/misc/perfetto-traces/opening.pftrace < <(sed 's/^duration_ms: .*/duration_ms: 17000/' "$look/traced.pbtxt") >/dev/null 2>&1 & tracer=$!
  sleep 3
  on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 15
  wait "$tracer"
  own=$(on_phone ls "$kept" | tr -d '\r' | grep '^own-' | sort | head -n 1)
  limit 60 adb -s "$phone" pull "$kept/${own:-none}" "profile-$n.json" >/dev/null 2>&1 || echo "Opening $n wrote nothing down."
  limit 60 adb -s "$phone" pull /data/misc/perfetto-traces/opening.pftrace "trace-$n.pftrace" >/dev/null 2>&1
done
kill "$between"
limit 30 adb -s "$phone" reverse tcp:3000 tcp:3000 >/dev/null
close_app
finger >/dev/null 2>&1
limit 200 adb -s "$phone" shell perfetto -c - --txt -o /data/misc/perfetto-traces/held.pftrace <"$look/held.pbtxt" >/dev/null 2>&1 & tracer=$!
sleep 3
on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 20
for _ in 1 2 3 4; do two_posts; done
all_tabs
all_tabs
on_phone dumpsys meminfo "$hevalo" >held.txt
wait "$tracer"
limit 60 adb -s "$phone" pull /data/misc/perfetto-traces/held.pftrace held.pftrace >/dev/null 2>&1 || echo 'Nothing noted down of its memory.'
on_phone "rm -f $kept/own-*.json"
ls -l profile-*.json *.pftrace
