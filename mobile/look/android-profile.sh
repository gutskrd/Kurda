#!/usr/bin/env bash
# android-profile.sh [walked]: opens Hevalo five times on the emulated phone, from a server as far away as the real one, and
# keeps what its own code did meanwhile as profile-<n>.json, with the map that names the file and line of each step. Every
# opening is traced by the phone as well (traced.pbtxt), which shows what the rest of the phone was busy with. Last it goes
# through eight posts and all five tabs while the phone notes who asked for the memory it holds (held.pftrace), and then
# through every page (held-pages.pftrace). After a walk, `walked` fetches what it wrote down on the way, ten seconds to a
# file named by when they ended. Needs a build made with PROFILE=true. Writing it all down makes the phone slower: what
# counts is which part is the larger, not its seconds.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
. "$look/android-measure.sh"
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

# held_over <name> <ms> <command…>: opens Hevalo anew and does the command while the phone notes who asks for memory. Noting
# from the first moment on, the phone gives up within a second. What lives in the engine for Java is written down whole at
# the end, with every picture as it looks: their pixels are close to half of what Hevalo holds.
held_over() {
  close_app
  on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 20
  limit $(($2 / 1000 + 90)) adb -s "$phone" shell perfetto -c - --txt -o "/data/misc/perfetto-traces/$1.pftrace" \
    < <(sed "s/^duration_ms: .*/duration_ms: $2/" "$look/held.pbtxt") >/dev/null 2>&1 & tracer=$!
  sleep 3
  "${@:3}"
  on_phone dumpsys meminfo "$hevalo" >"$1.txt"
  wait "$tracer"
  limit 120 adb -s "$phone" shell am dumpheap -g -b webp "$hevalo" "/data/local/tmp/$1.hprof" 2>&1 | tail -n 2
  on_phone dumpsys meminfo "$hevalo" >"$1-tidied.txt"
  limit 120 adb -s "$phone" exec-out "gzip -c /data/local/tmp/$1.hprof" >"$1.hprof.gz" && ls -l "$1.hprof.gz"
  on_phone "rm -f /data/local/tmp/$1.hprof"
  limit 60 adb -s "$phone" pull "/data/misc/perfetto-traces/$1.pftrace" "$1.pftrace" >/dev/null 2>&1 || echo "Nothing noted down of its memory ($1)."
}
posts_and_tabs() {
  for _ in 1 2 3 4; do two_posts; done
  all_tabs
  all_tabs
}
every_page() {
  for page in "${pages[@]}"; do
    open_link "$page" 3
    open_link home 1
  done
}
finger >/dev/null 2>&1
held_over held 90000 posts_and_tabs
limit 30 node "$look/book.mjs"
limit 30 node "$look/garden.mjs"
mapfile -t pages < <(limit 30 node "$look/addresses.mjs")
held_over held-pages 270000 every_page
on_phone "rm -f $kept/own-*.json"
ls -l profile-*.json *.pftrace
