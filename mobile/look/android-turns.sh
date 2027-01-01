#!/usr/bin/env bash
# android-turns.sh <other.apk>: measures Hevalo against another version of itself on one and the same phone, taking turns,
# so that neither a slower machine nor one that grows tired counts for or against either (android-pace.sh says the rest).
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-android.sh"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

round=0
for version in this other other this; do
  round=$((round + 1))
  app="$LOOK_APP"
  [ "$version" = other ] && app="$1"
  limit 600 adb -s "$phone" install -r "$app" >/dev/null || exit 1
  # Its very first opening writes down what the later ones go by.
  on_phone monkey -p "$hevalo" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 20
  LOOK_OUT="$LOOK_OUT/$round-$version" "$look/android-pace.sh" lesson | sed "s/^/$version, /"
done
