#!/usr/bin/env bash
# How long Hevalo takes to open from nothing on the emulated phone, and how much memory it holds once Home stands: first as
# somebody has it who just installed it, then as on a phone that has learned which of its code to prepare. Then how soon Home
# stands, and how smoothly its pages turn; with `lesson`, how a lesson keeps up too. This phone is slower than a real one: the
# numbers are for comparing one version of the app with another.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
. "$look/android-measure.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

# at <words>: the second of the first line in the phone's log that holds them.
at() { grep -m 1 -F -- "$1" <<<"$log" | awk '{ print $1 }'; }

# parts: what it holds it for, in MB: the framework's side, everything native (the app's own code and what it keeps among
# it), drawn pictures, and the files of the app itself. And how many threads it runs, each of which holds a little too. All
# the phone says of it is kept, which tells decoded pictures apart from the rest.
counted=0
parts() {
  local threads kept="memory-$((counted += 1)).txt"; threads=$(on_phone "ls /proc/\$(pidof $hevalo)/task" | wc -l)
  on_phone dumpsys meminfo "$hevalo" | tr -d '\r' >"$kept"
  awk -F: -v threads="$threads" '
    /^ *App Summary/ { on = 1 }
    on && /^ *(Java Heap|Native Heap|Code|Graphics|Private Other|System|TOTAL PSS):/ { split($2, kb, " "); name = $1; sub(/^ */, "", name); said = said sprintf("%s%s %d", said ? ", " : "", name, kb[1] / 1024) }
    END { print "holds, in MB: " said "; in " threads " threads" }' "$kept"
}

# open_often <words>: opens it five times over and says what each took.
open_often() {
  for _ in 1 2 3 4 5; do
    close_app
    on_phone logcat -c
    sleep 3
    on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    sleep 15
    log=$(on_phone logcat -d -v epoch '*:I')
    awk -v how="$1" -v start="$(at 'START u0')" -v shown="$(at "Displayed $hevalo")" -v code="$(at 'Running "main"')" -v held="$(held)" \
      'BEGIN { printf "opens, %s: first picture %.2f s, its own code %.2f s, holds %d MB\n", how, shown - start, code - start, held }'
  done
}

# counts: how long this phone takes to count to 200,000. The computers it is lent run up to a third apart: weigh two runs by it.
counts() {
  local from to
  read -r from to < <(on_phone 'a=$(date +%s%N); i=0; while [ $i -lt 200000 ]; do i=$((i + 1)); done; echo $a $(date +%s%N)' | tr -d '\r') || return 0
  echo "counts to 200,000 in $(((to - from) / 1000000)) ms"
}

close_app
finger >/dev/null 2>&1
counts
on_phone cmd package compile --reset "$hevalo"
open_often 'just installed'
on_phone cmd package compile -m speed-profile -f "$hevalo"
open_often 'learned'

# left: as people leave it, which is when it writes down what the next opening starts with.
left() { on_phone input keyevent 3; sleep 2; close_app; }

# filmed <name> <command…>: opens it with a command while the phone is filmed, and says how long after its window came its page
# stood there as it stays.
filmed() {
  local name=$1; shift
  limit 60 adb -s "$phone" shell screenrecord --size 540x1200 --bit-rate 4000000 --time-limit 30 /sdcard/opens.mp4 >/dev/null 2>&1 & local film=$!
  sleep 3
  "$@" >/dev/null 2>&1
  sleep 10
  on_phone pkill -INT screenrecord
  wait "$film" 2>/dev/null
  limit 60 adb -s "$phone" pull /sdcard/opens.mp4 "$name.mp4" >/dev/null 2>&1
  node "$look/stands.mjs" "$name.mp4"
}

# stands_often: opens it five times over as from the phone's start page and three times by a link to a post, as a tapped
# notification does, from a server as far away as the real one.
stands_often() {
  local n post home=() linked=()
  node "$look/far.mjs" 3001 3000 110 & local between=$!
  limit 30 adb -s "$phone" reverse tcp:3000 tcp:3001 >/dev/null
  on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 15
  for n in 1 2 3 4 5; do
    left
    home+=("$(filmed "opens-$n" on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1)")
  done
  post=$(limit 30 node "$look/addresses.mjs" | grep -m 1 '^app/library/')
  for n in 1 2 3; do
    left
    linked+=("$(filmed "linked-$n" on_phone am start -a android.intent.action.VIEW -d "hevalo://$post" "$hevalo")")
  done
  limit 30 adb -s "$phone" reverse tcp:3000 tcp:3000 >/dev/null
  kill "$between"
  echo "stands, from far away: Home ${home[*]} s after its window; a post opened by a link ${linked[*]}"
}
stands_often

limit 30 node "$look/unseen.mjs" && close_app
open_link home 20
picture pace-home.png
parts
for _ in 1 2 3 4; do smooth 'two posts further on Home' two_posts; done
parts
picture pace-further.png
cmp -s pace-home.png pace-further.png && echo 'After eight posts Home still stands on its first page.'
smooth 'all five tabs for the first time' all_tabs
for _ in 1 2 3 4 5; do smooth 'all five tabs once more' all_tabs; done
# heard: through what the phone has sounded for Hevalo so far, and how many of each: its pool for short sounds, or players.
heard() {
  echo "heard through: $(on_phone "dumpsys audio | grep -E \"/\$(pidof $hevalo)[^0-9]\"" | tr -d '\r' | grep -oE 'type:[A-Za-z.]+' | sort | uniq -c | tr -s ' ' | tr '\n' ';')"
}
# A chat: opened from the list, eight letters at the pace of a thumb, and what was written sent. The places are those of this phone.
open_chat() { on_phone input tap 540 1300; sleep 4; }
eight_letters() { on_phone 'for key in 46 43 38 62 30 29 47 62; do input keyevent $key; sleep 0.2; done'; sleep 1; }
send_it() { on_phone input tap 1004 2270; sleep 3; }
scroll_back() { flick 540 900 1700 220 1 2000; flick 540 1700 900 220 1 2000; }
on_phone am start -a android.intent.action.VIEW -d hevalo://app/messages "$hevalo" >/dev/null 2>&1
sleep 8
smooth 'a chat opened' open_chat
for n in 1 2 3 4; do
  on_phone input tap 480 2270
  sleep 3
  smooth 'eight letters typed in a chat' eight_letters
  picture "pace-typed-$n.png"
  on_phone input keyevent 4
  sleep 2
  smooth 'a message sent' send_it
done
picture pace-sent.png
smooth 'a chat scrolled back and forth' scroll_back
heard
on_phone input keyevent 4
sleep 2
# Left alone, it gives back what it no longer needs.
parts
sleep 60
parts
picture pace-tabs.png

# Pages that open over the tabs. Home is opened anew first, so that none of them has been drawn before.
page_of() { open_link "app/$1"; }
close_app
open_link home 15
smooth 'the games opened' page_of games
picture pace-games.png
smooth 'the letters opened' page_of letters

# The heart of Hevalo: the road's first lesson, opened, answered and gone on with. The places are those of this phone. Only
# when asked for, because the walks after this one expect the road as it was.
answered() { on_phone "input tap $1 $2; sleep 0.6; input tap 540 2271"; sleep 3; }
went_on() { on_phone input tap 540 2271; sleep 4; }
two_answers() { answered 540 1273; went_on; on_phone input tap 540 782; sleep 2; answered 776 1201; went_on; }
# first_lesson: takes back what was begun of it, goes Home and opens it.
first_lesson() {
  lesson=$(limit 30 node "$look/lesson.mjs")
  open_link home 4
}
long_line() { flick 540 500 1600 5000 1 1000 330; }
if [ "${1:-}" = lesson ]; then
  # Once unmeasured: over a new kind of question stands a tip, which each phone gets once.
  first_lesson
  page_of "learn/lesson/$lesson"
  on_phone input tap 540 1427
  sleep 2
  two_answers
  first_lesson
  smooth 'a lesson opened' page_of "learn/lesson/$lesson"
  picture pace-lesson-1.png
  smooth 'an answer given' answered 540 1273
  picture pace-lesson-2.png
  smooth 'on to the next question' went_on
  picture pace-lesson-3.png
  smooth 'an answer given' answered 776 1201
  picture pace-lesson-4.png
  smooth 'on to the next question' went_on
  parts

  # The page to draw on: the "+", Write, Draw and the brush. What is drawn is undone, so that no draft waits for who comes next.
  open_link home 4
  for place in '68 205' '614 2160' '759 418' '205 2290'; do
    on_phone input tap $place
    sleep 4
  done
  smooth 'a line drawn for five seconds' long_line
  smooth 'a line drawn for five seconds' long_line
  smooth 'twenty short lines drawn' flick 540 600 1500 160 20 150 60
  picture pace-drawn.png
  traced drawing 9000 long_line
  on_phone 'for _ in $(seq 23); do input tap 85 210; sleep 0.3; done'
  close_app
fi

three_openings() {
  for _ in 1 2 3; do
    left
    sleep 1
    on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    sleep 6
  done
}
turning() { two_posts; two_posts; all_tabs; }
traced opening 34000 three_openings
limit 30 node "$look/unseen.mjs" && close_app
open_link home 20
traced turning 34000 turning
traced games 14000 page_of games
[ "${1:-}" = lesson ] && first_lesson && traced lesson 16000 page_of "learn/lesson/$lesson"
exit 0
