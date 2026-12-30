#!/usr/bin/env bash
# Starts a simulated iPhone for the walk with Hevalo on it, and leaves it running.
set -euo pipefail
. "$(dirname "$0")/limit.sh"
quiet=$(cd "$(dirname "$0")" && pwd)/quiet.txt
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"

# Its own keyboard on the screen, as a hand would see it.
defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false
# A Mac that has just started wakes its simulators with the first question it is asked, which can take minutes.
phone=$(limit 400 xcrun simctl create Look "iPhone 17" || limit 400 xcrun simctl create Look "iPhone 17")

# A new phone studies its sample photos, fetches news and fills widgets for as long as it runs, which swamps the machine.
# The walk needs none of that. The phone reads this list each time it starts and leaves the services on it alone.
# Two services are not on it: without the photo library's (assetsd) the page to choose a photo stays empty, and without
# the widgets' (chronod) the phone finds none of the app's.
off="/private/var/tmp/com.apple.CoreSimulator.SimDevice.$phone"
mkdir -p "$off"
{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
  echo '<plist version="1.0"><dict>'
  sed 's|.*|<key>&</key><true/>|' "$quiet"
  echo '</dict></plist>'
} >"$off/disabled.plist"
plutil -lint "$off/disabled.plist"

echo "$(date +%T) starting"
limit 120 xcrun simctl boot "$phone"
limit 900 xcrun simctl bootstatus "$phone" -b
limit 120 xcrun simctl spawn "$phone" launchctl list >services.txt || true
limit 120 xcrun simctl spawn "$phone" launchctl print-disabled system >services-off.txt || true
echo "$(date +%T) started, $(wc -l <services.txt) services, $(grep -cE 'true|disabled$' services-off.txt) switched off"

for _ in $(seq 24); do
  load=$(sysctl -n vm.loadavg | awk '{ print int($2) }')
  echo "$(date +%T) load $load: $(ps -Ar -o pcpu= -o comm= | head -4 | sed 's|/.*/||' | tr '\n' ' ')"
  [ "$load" -lt 12 ] && break
  sleep 15
done

limit 300 xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
limit 300 xcrun simctl ui "$phone" appearance light
limit 600 xcrun simctl install "$phone" "$LOOK_APP"
# The walk opens pages by their link; this answers the phone's question whether Hevalo may open them.
limit 60 xcrun simctl spawn "$phone" defaults write com.apple.launchservices.schemeapproval 'com.apple.CoreSimulator.CoreSimulatorBridge-->hevalo' app.hevalo.mobile || true
limit 300 xcrun simctl launch "$phone" app.hevalo.mobile
sleep 20
limit 120 xcrun simctl io "$phone" screenshot first-start.png
# Its first page never stops moving, which keeps a small Mac too busy to answer while the hand gets ready.
limit 120 xcrun simctl terminate "$phone" app.hevalo.mobile || true
