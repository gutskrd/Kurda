#!/usr/bin/env bash
# Starts a simulated iPhone for the walk with Hevalo on it, and leaves it running.
set -euo pipefail
. "$(dirname "$0")/limit.sh"
mkdir -p "$LOOK_OUT" && cd "$LOOK_OUT"

# Its own keyboard on the screen, as a hand would see it.
defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false
phone=$(limit 120 xcrun simctl create Look "iPhone 17")
limit 120 xcrun simctl boot "$phone"
limit 600 xcrun simctl bootstatus "$phone" -b
limit 60 xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
limit 60 xcrun simctl ui "$phone" appearance light
limit 300 xcrun simctl install "$phone" "$LOOK_APP"
limit 120 xcrun simctl launch "$phone" app.hevalo.mobile
sleep 20
limit 60 xcrun simctl io "$phone" screenshot first-start.png
