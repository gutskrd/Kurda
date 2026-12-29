#!/usr/bin/env bash
# film.sh <scene…>: films each scene asked for (flows/*.yaml) on the phone that phone.sh or android-phone.sh started, with
# what the phone plays. LOOK_OUT gets <scene>.mp4 and <scene>.wav, and steps.txt says when each page was looked at.
set -uo pipefail
# Job control: each program in the background gets a group of its own, which can be stopped as one.
set -m
film="$(cd "$(dirname "$0")" && pwd)"
. "$film/../limit.sh"
. "$film/../on-${LOOK_PHONE:-iphone}.sh"
. "$film/on-${LOOK_PHONE:-iphone}.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

node "$film/clock.mjs" "$PWD/steps.txt" >clock.log 2>&1 & clock=$!
trap 'kill "$clock" 2>/dev/null' EXIT
sleep 1
note() { curl -fsS -m 5 -o /dev/null "http://127.0.0.1:4571/0/$1"; }

failed=0
for scene in "$@"; do
  echo "$(date +%T) $scene"
  restless "$scene" && still true >/dev/null 2>&1
  friend=
  [ "$scene" = chat ] && { node "$film/answer.mjs" >answer.log 2>&1 & friend=$!; sleep 3; }
  sound_on "$scene.wav" >"$scene-sound.log" 2>&1 & sound=$!
  note "$scene/sound"
  picture_on "$scene" >"$scene-picture.log" 2>&1 & picture=$!
  picture_runs "$scene"
  note "$scene/picture"
  kept=$(mktemp -d "$RUNNER_TEMP/film.XXXXXX")
  hand test --test-output-dir "$kept" "$film/flows/$scene.yaml" >"$scene.log" 2>&1 || {
    failed=1
    echo "failed: $scene"
    tail -25 "$scene.log"
    picture "$scene-failed.png"
  }
  note "$scene/end"
  picture_off "$scene" "$picture"
  kill -INT -- "-$sound" 2>/dev/null
  wait "$sound" 2>/dev/null
  phone_says "$scene"
  [ -n "$friend" ] && kill "$friend" 2>/dev/null
  restless "$scene" && still false >/dev/null 2>&1
done
ls -l
exit "$failed"
