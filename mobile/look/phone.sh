#!/usr/bin/env bash
# Starts a simulated iPhone for the walk with Hevalo on it, and leaves it running.
set -euo pipefail
. "$(dirname "$0")/limit.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"

# Its own keyboard on the screen, as a hand would see it.
defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false
phone=$(limit 120 xcrun simctl create Look "iPhone 17")
limit 120 xcrun simctl boot "$phone"
limit 900 xcrun simctl bootstatus "$phone" -b

# A new phone studies its sample photos, fetches news and fills widgets for as long as it runs, which swamps the machine.
# The walk needs none of that, so those services are switched off inside this phone.
quiet='mediaanalysisd|photoanalysisd|health|fitcore|fitness|news|weather|sports|passd|passbook|nano|watch|companion|suggestd|duetexpertd|biomesync|siri|assistant|corespeechd|parsec|searchd|spotlight|triald|cloudd|icloud|bird$|remindd|calaccessd|dataaccessd|homed|tipsd|gamed|mapspush|navd|intelligence|generative|modelcatalog|modelmanager|textunderstanding|proactive|rapportd|sharingd|findmy|translationd|podcast|books|amsengagement|chronod|email'
limit 120 xcrun simctl spawn "$phone" launchctl list >services.txt || true
off=0
for service in $(awk '{ print $3 }' services.txt | grep '^com\.apple\.' | grep -iE "$quiet"); do
  limit 30 xcrun simctl spawn "$phone" launchctl disable "system/$service" 2>>services-refused.txt || continue
  limit 30 xcrun simctl spawn "$phone" launchctl bootout "system/$service" 2>>services-refused.txt || true
  off=$((off + 1))
done
echo "$(date +%T) $off of $(wc -l <services.txt) services switched off"

for _ in $(seq 24); do
  # What comes back all the same is put to sleep: a sleeping program is not started again.
  pkill -STOP -x 'mediaanalysisd|photoanalysisd' || true
  load=$(sysctl -n vm.loadavg | awk '{ print int($2) }')
  echo "$(date +%T) load $load: $(ps -Ar -o pcpu= -o comm= | head -4 | sed 's|/.*/||' | tr '\n' ' ')"
  [ "$load" -lt 12 ] && break
  sleep 15
done

limit 300 xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
limit 300 xcrun simctl ui "$phone" appearance light
limit 600 xcrun simctl install "$phone" "$LOOK_APP"
limit 300 xcrun simctl launch "$phone" app.hevalo.mobile
sleep 20
limit 120 xcrun simctl io "$phone" screenshot first-start.png
