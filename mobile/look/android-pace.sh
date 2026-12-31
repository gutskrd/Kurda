#!/usr/bin/env bash
# How long Hevalo takes to open from nothing on the emulated phone, and how much memory it holds once Home stands: first as
# somebody has it who just installed it, then as on a phone that has learned which of its code to prepare. This phone is slower
# than a real one: the numbers are for comparing one version of the app with another.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

# at <words>: the second of the first line in the phone's log that holds them.
at() { grep -m 1 -F -- "$1" <<<"$log" | awk '{ print $1 }'; }

# open_often <words>: opens it five times over and says what each took.
open_often() {
  for _ in 1 2 3 4 5; do
    close_app
    on_phone logcat -c
    sleep 3
    on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    sleep 15
    log=$(on_phone logcat -d -v epoch '*:I')
    held=$(on_phone dumpsys meminfo "$hevalo" | awk '/TOTAL PSS:/ { printf "%d", $3 / 1024; exit }')
    awk -v how="$1" -v start="$(at 'START u0')" -v shown="$(at "Displayed $hevalo")" -v code="$(at 'Running "main"')" -v held="$held" \
      'BEGIN { printf "opens, %s: first picture %.2f s, its own code %.2f s, holds %d MB\n", how, shown - start, code - start, held }'
  done
}

close_app
on_phone cmd package compile --reset "$hevalo"
open_often 'just installed'
on_phone cmd package compile -m speed-profile -f "$hevalo"
open_often 'learned'
