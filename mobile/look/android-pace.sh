#!/usr/bin/env bash
# How long Hevalo takes to open from nothing on the emulated phone, and how much memory it holds once Home stands: first as
# somebody has it who just installed it, then as on a phone that has learned which of its code to prepare. Then how smoothly
# its pages turn. This phone is slower than a real one: the numbers are for comparing one version of the app with another.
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

close_app
on_phone cmd package compile --reset "$hevalo"
open_often 'just installed'
on_phone cmd package compile -m speed-profile -f "$hevalo"
open_often 'learned'

# smooth <words> <commands…>: does it, then says how long the phone's main thread worked on each frame meanwhile. Longer than
# 16 ms and a frame is late. What the picture chip does is left out: this phone has none.
smooth() {
  on_phone dumpsys gfxinfo "$hevalo" reset >/dev/null
  "${@:2}" >/dev/null 2>&1
  on_phone dumpsys gfxinfo "$hevalo" framestats | tr -d '\r' | awk -F, -v what="$1" -v held="$(held)" '
    /^Flags,/ { for (i = 1; i <= NF; i++) { if ($i == "HandleInputStart") from = i; if ($i == "SyncQueued") to = i } next }
    from && $1 == "0" && $to > $from && !seen[$from]++ { ms[++n] = ($to - $from) / 1000000 }
    END {
      for (i = 2; i <= n; i++) for (j = i; j > 1 && ms[j] > ms[j - 1]; j--) { t = ms[j]; ms[j] = ms[j - 1]; ms[j - 1] = t }
      for (i = 1; i <= n; i++) { all += ms[i]; late += ms[i] > 16 }
      printf "smooth, %s: %d frames, %d late, the slowest %.0f, %.0f and %.0f ms, %.1f ms each, holds %d MB\n", what, n, late, ms[1], ms[2], ms[3], n ? all / n : 0, held
    }'
}
next_post() { on_phone input swipe 540 1700 540 500 220; sleep 2; }
two_posts() { next_post; next_post; }
# The places of the five tabs, on the phone android-phone.sh makes.
all_tabs() { for across in 352 563 783 994 133; do on_phone input tap "$across" 2235; sleep 3; done; }

limit 30 node "$look/unseen.mjs" && close_app
on_phone am start -a android.intent.action.VIEW -d hevalo://home "$hevalo" >/dev/null 2>&1
sleep 20
picture pace-home.png
for _ in 1 2 3 4; do smooth 'two posts further on Home' two_posts; done
picture pace-further.png
smooth 'all five tabs for the first time' all_tabs
smooth 'all five tabs once more' all_tabs
picture pace-tabs.png
