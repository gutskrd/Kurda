#!/usr/bin/env bash
# How long Hevalo takes to open from nothing on the emulated phone, and how much memory it holds once Home stands: first as
# somebody has it who just installed it, then as on a phone that has learned which of its code to prepare. Then how soon Home
# stands, and how smoothly its pages turn; with `lesson`, how a lesson keeps up too. This phone is slower than a real one: the
# numbers are for comparing one version of the app with another.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

# at <words>: the second of the first line in the phone's log that holds them.
at() { grep -m 1 -F -- "$1" <<<"$log" | awk '{ print $1 }'; }

# held: the memory it holds now, in MB.
held() { on_phone dumpsys meminfo "$hevalo" | awk '/TOTAL PSS:/ { printf "%d", $3 / 1024; exit }'; }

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

# stands_often: opens it five times over, filmed, from a server as far away as the real one, and says how long Home took to
# stand there as it stays.
stands_often() {
  local n stood=()
  node "$look/far.mjs" 3001 3000 110 & local between=$!
  limit 30 adb -s "$phone" reverse tcp:3000 tcp:3001 >/dev/null
  on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 15
  for n in 1 2 3 4 5; do
    left
    limit 60 adb -s "$phone" shell screenrecord --size 540x1200 --bit-rate 4000000 --time-limit 30 /sdcard/opens.mp4 >/dev/null 2>&1 & local film=$!
    sleep 3
    on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    sleep 10
    on_phone pkill -INT screenrecord
    wait "$film" 2>/dev/null
    limit 60 adb -s "$phone" pull /sdcard/opens.mp4 "opens-$n.mp4" >/dev/null 2>&1
    stood+=("$(node "$look/stands.mjs" "opens-$n.mp4")")
  done
  limit 30 adb -s "$phone" reverse tcp:3000 tcp:3000 >/dev/null
  kill "$between"
  echo "stands, from far away: Home after ${stood[*]} s"
}
stands_often

# worked: how long the app's own code has been at work since it was opened, and the phone's main thread for it, in ms.
worked() {
  on_phone "pid=\$(pidof $hevalo); echo \$pid; cat /proc/\$pid/task/*/stat" | tr -d '\r' | awk '
    NR == 1 { pid = $1; next }
    { thread = $1; named = $0; sub(/^.*\) /, ""); ms = ($12 + $13) * 10 }
    thread == pid { main += ms }
    named ~ /\(mqt.*js\)/ { code += ms }
    END { print code + 0, main + 0 }'
}

# smooth <words> <commands…>: does it, then says how long the phone's main thread worked on each frame meanwhile. Longer than
# 16 ms and a frame is late. What the picture chip does is left out: this phone has none. All the phone says of it is kept.
# Last, what it took in all: the less both threads work for it, the less it costs an old phone and its battery.
turn=0
smooth() {
  local kept="pace-$((turn += 1)).txt" before after
  on_phone dumpsys gfxinfo "$hevalo" reset >/dev/null
  before=$(worked)
  "${@:2}" >/dev/null 2>&1
  after=$(worked)
  on_phone dumpsys gfxinfo "$hevalo" framestats | tr -d '\r' >"$kept"
  awk -F, -v what="$1" -v held="$(held)" -v took="$(awk '{ print "its own code took " $3 - $1 " ms, the main thread " $4 - $2 }' <<<"$before $after")" '
    /Total frames rendered:/ && !drawn { drawn = $0; sub(/.*: */, "", drawn) }
    /Number Slow UI thread:/ && !slow { slow = $0; sub(/.*: */, "", slow) }
    /Flags,/ { for (i = 1; i <= NF; i++) { if ($i == "HandleInputStart") from = i; if ($i == "SyncQueued") to = i } next }
    # The first picture of a window (1) and one that was not drawn after all (8) say nothing of a swipe.
    from && NF >= to && int($1 % 2) == 0 && $1 < 8 && $to > $from && !seen[$from]++ { ms[++n] = ($to - $from) / 1000000 }
    END {
      for (i = 2; i <= n; i++) for (j = i; j > 1 && ms[j] > ms[j - 1]; j--) { t = ms[j]; ms[j] = ms[j - 1]; ms[j - 1] = t }
      for (i = 1; i <= n; i++) { all += ms[i]; late += ms[i] > 16 }
      printf "smooth, %s: %d frames, %d late, the slowest %.0f, %.0f and %.0f ms, %.1f ms each; of all %s drawn %s were slow; holds %d MB; %s\n", what, n, late, ms[1], ms[2], ms[3], n ? all / n : 0, drawn, slow, held, took
    }' "$kept"
}

limit 30 node "$look/unseen.mjs" && close_app
on_phone am start -a android.intent.action.VIEW -d hevalo://home "$hevalo" >/dev/null 2>&1
sleep 20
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
page_of() { on_phone am start -a android.intent.action.VIEW -d "hevalo://app/$1" "$hevalo" >/dev/null 2>&1; sleep 6; }
close_app
on_phone am start -a android.intent.action.VIEW -d hevalo://home "$hevalo" >/dev/null 2>&1
sleep 15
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
  on_phone am start -a android.intent.action.VIEW -d hevalo://home "$hevalo" >/dev/null 2>&1
  sleep 4
}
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
fi

# traced <name> <milliseconds> <commands…>: does it while the phone's own tracer writes down which thread works when and what
# it is busy with, kept as <name>.pftrace for any trace viewer. Last, because writing it down makes the phone slower.
traced() {
  local kept="/data/misc/perfetto-traces/$1.pftrace"
  sed "s/^duration_ms: .*/duration_ms: $2/" "$look/traced.pbtxt" | limit 90 adb -s "$phone" shell perfetto -c - --txt -o "$kept" >/dev/null 2>&1 & local tracer=$!
  sleep 3
  "${@:3}"
  wait "$tracer"
  limit 60 adb -s "$phone" pull "$kept" "$1.pftrace" >/dev/null 2>&1 || echo "No trace of $1."
}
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
on_phone am start -a android.intent.action.VIEW -d hevalo://home "$hevalo" >/dev/null 2>&1
sleep 20
traced turning 34000 turning
traced games 14000 page_of games
[ "${1:-}" = lesson ] && first_lesson && traced lesson 16000 page_of "learn/lesson/$lesson"
exit 0
