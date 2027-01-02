#!/usr/bin/env bash
# Which of the app's pages keep the emulated phone busiest as they open. Each is opened once by its address, over Home, and
# what the app's own code and the phone's main thread did for it is said, with a picture of it. The busiest are then opened
# again in an app just started, with the phone's tracer on, which tells what they were busy with.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
. "$look/android-measure.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }
TRACED=6

mapfile -t pages < <(limit 30 node "$look/addresses.mjs")
# The tabs are seen once first, so that the page that happens to come first does not pay for what all share.
start_anew() { close_app; open_link home 15; }
# What people come back to: lessons on the road, and a garden that has grown.
close_app
limit 30 node "$look/book.mjs"
limit 30 node "$look/garden.mjs"
start_anew
all_tabs
holders 'the tabs seen once'

seen() { open_link home 2; smooth "the page $1" open_link "$1"; }
for page in "${pages[@]}"; do
  still_open || { echo "Hevalo went away before $page."; start_anew; }
  seen "$page" >said.txt
  # The emulated phone itself ends now and then (on-android.sh). It is started again and the page taken once more.
  if [ -z "$(find_phone)" ]; then
    echo "The emulated phone ended on $page. What is held from here on counts the pages since."
    bring_back "${page//\//-}"
    start_anew
    all_tabs
    seen "$page" >said.txt
  fi
  cat said.txt
  picture "${page//\//-}.png"
done | tee survey.txt

# What stays of it once the pages are left, then in the background, and when the phone asks for room: an app that holds much
# there is the first a small phone ends, and then opens from nothing the next time.
holders 'every page seen'
open_link home 5
holders 'back at Home'
on_phone input keyevent KEYCODE_HOME
sleep 10
holders 'in the background'
on_phone am send-trim-memory "$hevalo" BACKGROUND
sleep 5
holders 'asked for room'

# The busiest first: what the main thread did, in ms, and the page.
sed -nE 's/^smooth, the page ([^:]+):.* main thread ([0-9]+)$/\2 \1/p' survey.txt | sort -rn >busiest.txt
echo "busiest, in ms of the main thread: $(head -12 busiest.txt | awk '{ printf "%s%s %d", (NR > 1 ? ", " : ""), $2, $1 }')"
mapfile -t busiest < <(head -"$TRACED" busiest.txt | cut -d' ' -f2)
for page in "${busiest[@]}"; do
  start_anew
  traced "page-${page//\//-}" 12000 open_link "$page"
done
exit 0
