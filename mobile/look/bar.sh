#!/usr/bin/env bash
# bar.sh: starts Hevalo in several ways, with a picture of the bottom bar each time and a list of what it is made of.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(limit 60 xcrun simctl list devices booted | sed -nE 's/^ *Look \(([0-9A-F-]+)\).*/\1/p' | head -1)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

close() { limit 60 xcrun simctl terminate "$phone" app.hevalo.mobile >/dev/null 2>&1; sleep 2; }
shot() { limit 60 xcrun simctl io "$phone" screenshot "bar-$1.png" >/dev/null 2>&1; echo "$(date +%T) $1"; }
made_of() {
  local running
  running=$(pgrep -f 'Hevalo[.]app/Hevalo( |$)' | head -1)
  limit 120 lldb --batch -p "$running" \
    -o 'expr -l objc -O -- (id)[(id)[(id)[UIApplication sharedApplication] keyWindow] recursiveDescription]' \
    -o 'expr -l objc -O -- (id)[(id)[(id)[(id)[UIApplication sharedApplication] keyWindow] rootViewController] _printHierarchy]' \
    -o detach >"bar-$1.txt" 2>&1 </dev/null
  echo "$(date +%T) $1: $(wc -l <"bar-$1.txt") lines"
}
start() { close; limit 120 xcrun simctl launch "$phone" app.hevalo.mobile -lookBar "$1" >/dev/null 2>&1; sleep 14; }

start 0 && shot plain && made_of plain
cat >scroll.yaml <<'EOT'
appId: app.hevalo.mobile
---
- swipe: { start: "50%,75%", end: "50%,20%", duration: 180 }
- swipe: { start: "50%,30%", end: "50%,80%", duration: 180 }
- swipe: { start: "50%,30%", end: "50%,80%", duration: 180 }
EOT
limit 120 maestro --device "$phone" test --no-reinstall-driver scroll.yaml >scroll.log 2>&1
sleep 3; shot plain-scrolled; made_of plain-scrolled
close; limit 60 xcrun simctl openurl "$phone" hevalo://home; sleep 14; shot link-home
close; limit 60 xcrun simctl openurl "$phone" hevalo://app/games; sleep 14; shot link-games; made_of link-games
close; limit 60 xcrun simctl openurl "$phone" hevalo://app/settings; sleep 14; limit 60 xcrun simctl openurl "$phone" hevalo://home; sleep 6; shot link-settings-home
for way in 1 2 3 4; do start "$way"; shot "way-$way"; done
close
exit 0
