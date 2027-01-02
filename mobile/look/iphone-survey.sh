#!/usr/bin/env bash
# Which of the app's pages keep a simulated iPhone busiest, as android-survey.sh asks it of Android. Each is opened once by
# its address, over Home. Said is how long the main thread and the whole app worked for it, and how long the main thread
# works each second once the page stands, for what never rests empties a battery. The busiest are then opened again in an
# app just started, and what the app is doing is written down a thousand times a second.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-iphone.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }
SAMPLED=6
REST=3

# A simulated iPhone's app is a program of the Mac, which the Mac's own tools can look at.
number() { limit 60 xcrun simctl spawn "$phone" launchctl list | awk -v app="UIKitApplication:$hevalo[" 'index($3, app) == 1 { print $1 + 0 }'; }
open_link() { limit 30 xcrun simctl openurl "$phone" "hevalo://$1"; sleep "${2:-5}"; }
start_anew() {
  close_app
  limit 60 xcrun simctl launch "$phone" "$hevalo"
  sleep 15
  app=$(number)
} >/dev/null 2>&1

# worked: how long the main thread has been at work since Hevalo was opened, and all of Hevalo, in ms. Threads that have ended
# are missing from the list, not from the whole.
worked() {
  { ps -o time= -p "$app"; ps -M -p "$app"; } | awk '
    {
      ms = 0
      for (i = 1; i <= NF; i++) if ($i ~ /^[0-9]+:[0-9][0-9]\.[0-9][0-9]$/) { split($i, t, ":"); ms += (t[1] * 60 + t[2]) * 1000 }
      if (NR == 1) all = ms
      if (NR == 3) main = ms
    }
    END { print main + 0, all + 0 }'
}

# busy <words> <commands…>: does it and says what it took, then what goes on once it stands.
busy() {
  local before after later
  before=$(worked); "${@:2}" >/dev/null 2>&1
  after=$(worked); sleep "$REST"; later=$(worked)
  awk -v what="$1" -v rest="$REST" '{ printf "busy, %s: main thread %d of %d ms; at rest %d of %d ms a second\n", what, $3 - $1, $4 - $2, ($5 - $3) / rest, ($6 - $4) / rest }' <<<"$before $after $later"
}

# holders <when>: how much memory Hevalo holds, and the largest parts of it. All the Mac says of it is kept.
# How large each picture of a page is that it holds is kept beside it.
asked=0
holders() {
  local kept="memory-$((asked += 1)).txt"
  sudo -n vmmap "$app" 2>/dev/null | grep -E '^(CG raster data|CG image|CoreAnimation|Image ?IO)' >"pieces-$asked.txt"
  sudo -n footprint "$app" >"$kept" 2>&1
  awk -v when="$1" '
    /Footprint:/ { total = $0; sub(/.*Footprint: */, "", total); sub(/ \(.*/, "", total) }
    /^ *[0-9.]+ [KMG]B / && shown < 7 { name = $0; sub(/^ *([0-9.]+ [KMG]?B +)+[0-9]+ +/, "", name); if (name != "TOTAL") { parts = parts sprintf("%s%s %s %s", shown ? ", " : "", name, $1, $2); shown++ } }
    END { printf "memory, %s: %s: %s\n", when, total, parts }' "$kept"
}

# pieces: each piece of memory of 900 KB or more kept for pictures: what it is for, its size, where it lies. Only those
# that hold something: a piece let go of often keeps its address and nothing else.
pieces() {
  sudo -n vmmap "$app" 2>/dev/null | awk '
    function kb(text) { return (text + 0) * (text ~ /M$/ ? 1024 : 1) }
    /^(CG raster data|Image ?IO)/ && match($0, /[0-9a-f]+-[0-9a-f]+/) {
      at = substr($0, RSTART, RLENGTH); sub(/-.*/, "", at)
      parts = $0; sub(/.*\[ */, "", parts); sub(/\].*/, "", parts)
      # Its size, what of it is in memory, what was written, and what the phone has packed away.
      if (split(parts, of, " ") == 4 && kb(of[1]) >= 900 && kb(of[3]) + kb(of[4]) > 0) print /^CG/ ? "drawn" : "read", of[1], at
    }'
}

# large <page>: the large pictures Hevalo holds once a page has been looked at, told only when they have changed.
held=''
large() {
  local now
  now=$(pieces | awk '$1 == "drawn" { print $2 }' | sort -rn | uniq -c | awk '{ printf "%s%d x %s", (NR > 1 ? ", " : ""), $1, $2 }')
  [ "$now" = "$held" ] || echo "large pictures after $1: ${now:-none}"
  held=$now
}

# things <name>: which kinds of objects Hevalo holds, those that take the most room first, kept as things-<name>.txt.
things() { limit 120 sudo -n heap -sortBySize "$app" 2>&1 | head -150 >"things-$1.txt"; }

# makers: who made the large pictures Hevalo holds, two of each size, asked of an app that notes what every piece of its
# memory was asked for by. That makes it slow, so nothing else is measured in it. Kept whole as makers.txt.
makers() {
  close_app
  SIMCTL_CHILD_MallocStackLogging=vm limit 60 xcrun simctl launch "$phone" "$hevalo"
  sleep 20
  app=$(number)
  for page in learn home garden home app/shop home app/book/1 home; do open_link "$page"; done
  pieces | awk '++seen[$2] <= 2 { print $2, $3 }' >large.txt
  while read -r size at <&3; do
    echo "== $size"
    limit 60 sudo -n malloc_history "$app" "0x$at" | tr '|' '\n'
  done 3<large.txt >makers.txt
} >/dev/null 2>&1

# sampled <name> <seconds> <commands…>: does it while the Mac notes what each thread is doing, kept as <name>.txt.
sampled() {
  sudo -n sample "$app" "$2" 1 -mayDie -file "$1.txt" >/dev/null 2>&1 & local noting=$!
  sleep 1
  "${@:3}" >/dev/null 2>&1
  wait "$noting"
}

close_app >/dev/null 2>&1
# What people come back to: lessons on the road, and a garden that has grown.
limit 30 node "$look/book.mjs"
limit 30 node "$look/garden.mjs"
start_anew
# Everything since it was started: the numbers begin at nothing with each opening.
worked | awk '{ printf "busy, the opening: main thread %d of %d ms\n", $1, $2 }'
holders 'Home alone'
picture home.png >/dev/null 2>&1
things home
for tab in learn garden messages profile home; do
  busy "the tab $tab, first time" open_link "$tab"
  holders "after the tab $tab"
done
for tab in learn garden messages profile home; do busy "the tab $tab, again" open_link "$tab"; done

limit 30 node "$look/addresses.mjs" >addresses.txt
while read -r page <&3; do
  still_open || { echo "Hevalo went away before $page."; start_anew; }
  open_link home 2 >/dev/null 2>&1
  busy "the page $page" open_link "$page"
  picture "$(tr / - <<<"$page").png" >/dev/null 2>&1
  large "$page"
done 3<addresses.txt | tee survey.txt
holders 'every page seen'
things every-page
open_link home 5 >/dev/null 2>&1
holders 'back at Home'
# An app that holds much while it is not looked at is the first a phone ends, and then opens from nothing the next time.
limit 60 xcrun simctl launch "$phone" com.apple.Preferences >/dev/null 2>&1
sleep 10
holders 'in the background'

sed -nE 's/^busy, the page ([^:]+): main thread (-?[0-9]+) of.*/\2 \1/p' survey.txt | sort -rn >busiest.txt
echo "busiest, in ms of the main thread: $(head -12 busiest.txt | awk '{ printf "%s%s %d", (NR > 1 ? ", " : ""), $2, $1 }')"
sed -nE 's/^busy, the page ([^:]+):.* at rest (-?[0-9]+) of.*/\2 \1/p' survey.txt | sort -rn >restless.txt
echo "restless, in ms of the main thread a second: $(head -12 restless.txt | awk '{ printf "%s%s %d", (NR > 1 ? ", " : ""), $2, $1 }')"

{ head -"$SAMPLED" busiest.txt; head -3 restless.txt; } | cut -d' ' -f2 | sort -u >again.txt
# After the phone's own settings have been in front, the first links take longer to arrive than a note lasts.
start_anew
for _ in 1 2 3; do open_link home 3 >/dev/null 2>&1; done
while read -r page <&3; do
  start_anew
  sampled "page-$(tr / - <<<"$page")" 9 open_link "$page"
done 3<again.txt
start_anew
sampled home-at-rest 5 sleep 4
close_app >/dev/null 2>&1
sudo -n sample Hevalo 8 1 -wait -mayDie -file opening.txt >/dev/null 2>&1 & noting=$!
sleep 2
start_anew
wait "$noting"
# The swipes of the tapping tool: it looks at the page between them, which shows in the notes under its own names.
sampled turning 25 hand test "$look/turning.yaml"
makers
echo "Made by, the last calls of each large picture:"
awk '/^== / { if (n) print line; line = $0 ":"; n = 1; next } /RCT|RNS|RNSVG|Expo|SD[A-Z]|SkS|Hevalo|ImageIO|UIGraphics|CI[A-Z]/ { gsub(/^ +| +$/, ""); line = line " | " substr($0, 1, 90) } END { if (n) print line }' makers.txt | cut -c1-1500
exit 0
