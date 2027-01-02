#!/usr/bin/env bash
# Apple's own accessibility audit of every page a link can open: words too pale for their ground, buttons too small for a
# finger, pictures a screen reader has no words for, letters that are cut. Asked in light and in dark, and for what is cut
# with the phone's largest usual letters too. Started by hand (iphone.yml, `audit`), since it takes half an hour.
set -uo pipefail
look="$(cd "$(dirname "$0")" && pwd)"
. "$look/limit.sh"
. "$look/on-iphone.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"
phone=$(find_phone)
[ -n "$phone" ] || { echo 'No phone is running.'; exit 1; }

limit 30 node "$look/book.mjs"
limit 30 node "$look/garden.mjs"
{ echo home; limit 30 node "$look/addresses.mjs"; } >addresses.txt
# A page that never rests would keep the audit waiting for it.
still true
limit 300 maestro --device "$phone" test --no-reinstall-driver "$look/flows/follow-the-phone.yaml" >follow.log 2>&1 || { echo 'Hevalo stays dark:'; tail -15 follow.log; }

desk=$(mktemp -d)
# The library that writes such projects comes with the one that fetches the app's native parts.
ruby -rxcodeproj -e '' 2>/dev/null || gem install --no-document --user-install xcodeproj
ruby "$look/audit/project.rb" "$desk" || exit 1
TEST_RUNNER_LOOK_DESK="$desk" xcodebuild test -project "$desk/Audit.xcodeproj" -scheme Audit -destination "id=$phone" \
  -derivedDataPath "$desk/built" >audit.log 2>&1 &
asking=$!

# waits <seconds> <words> <file>: until that file of the desk holds those words, for as long as the audit runs.
waits() {
  for _ in $(seq $(($1 * 2))); do
    [ -f "$desk/$3" ] && [ "$(cat "$desk/$3")" = "$2" ] && return 0
    kill -0 "$asking" 2>/dev/null || return 1
    sleep 0.5
  done
  return 1
}

waits 900 '' ready || { echo 'The audit did not start:'; tail -40 audit.log; exit 1; }
for as in light dark large; do
  letters "$([ "$as" = large ] && echo large || echo usual)"
  appearance "$([ "$as" = dark ] && echo dark || echo light)"
  close_app
  limit 60 xcrun simctl launch "$phone" "$hevalo" >/dev/null 2>&1
  sleep 15
  while read -r page <&3; do
    limit 30 xcrun simctl openurl "$phone" "hevalo://$page" >/dev/null 2>&1
    sleep 4
    picture "$as-$(tr / - <<<"$page").png" >/dev/null 2>&1
    echo "$as $page" >"$desk/ask"
    waits 120 "$as $page" 'done' || echo "No answer about $as $page."
  done 3<addresses.txt
done
echo end >"$desk/ask"
letters usual
appearance light
still false
cp "$desk/said" findings.txt 2>/dev/null || : >findings.txt
wait "$asking"
echo 'found, by kind:'
cut -f1,2 findings.txt | awk -F'\t' '{ split($1, a, " "); print a[1] "\t" $2 }' | sort | uniq -c | sort -rn
