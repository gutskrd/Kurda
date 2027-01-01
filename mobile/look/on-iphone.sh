# What a walk asks of the phone, on a simulated iPhone. The same names stand in on-android.sh; both need limit.sh.
hevalo=app.hevalo.mobile
find_phone() { limit 60 xcrun simctl list devices booted | sed -nE 's/^ *Look \(([0-9A-F-]+)\).*/\1/p' | head -1; }
picture() { limit 60 xcrun simctl io "$phone" screenshot "$1"; }
close_app() { limit 60 xcrun simctl terminate "$phone" "$hevalo"; }
still_open() { limit 60 xcrun simctl spawn "$phone" launchctl list | awk -v app="UIKitApplication:$hevalo[" 'index($3, app) == 1 && $1 != "-" { found = 1 } END { exit !found }'; }
# appearance <light|dark>
appearance() { limit 60 xcrun simctl ui "$phone" appearance "$1"; }
# letters <usual|large>
letters() { limit 60 xcrun simctl ui "$phone" content_size "$([ "$1" = large ] && echo accessibility-large || echo large)"; }
# still <true|false>: Reduce Motion, which Hevalo reads as it starts, so an open Hevalo is closed.
still() {
  limit 60 xcrun simctl spawn "$phone" defaults write com.apple.Accessibility ReduceMotionEnabled -bool "$1"
  close_app
}
# allow_microphone: and for the next minutes something to hear, played into the Mac's pretended microphone (iphone.yml).
allow_microphone() {
  limit 60 xcrun simctl privacy "$phone" grant microphone "$hevalo"
  limit 600 sh -c 'while afplay /System/Library/Sounds/Submarine.aiff; do :; done' >/dev/null 2>&1 &
}
# reminders: one every few seconds, worded and addressed as Hevalo's server sends them.
reminders() {
  echo '{"aps":{"alert":{"title":"Nanê germ","body":"Your lessons are waiting"}},"body":{"category":"streak"}}' >"$RUNNER_TEMP/reminder.json"
  while sleep 10; do limit 30 xcrun simctl push "$phone" "$hevalo" "$RUNNER_TEMP/reminder.json"; done
}
# restless <flow>: whether it stands on a page that never stops moving, which this phone cannot be tapped through.
restless() { false; }
# The program that taps is running already (hand.sh).
hand() { maestro --device "$phone" "$1" --no-reinstall-driver "${@:2}"; }

# strip <folder>: one picture after another, for what moves under a finger. A film would starve these machines.
strip() {
  mkdir -p "$1"
  for number in $(seq -w 300); do
    limit 20 xcrun simctl io "$phone" screenshot --type=jpeg "$1/$number.jpg"
    sleep 0.3
  done
}
end_strip() { kill -KILL -- "-$2" 2>/dev/null; }

# reports <flow>: what the phone wrote down as the app failed or closed. The machine writes a crash report a little after.
reports() {
  sleep 5
  find ~/Library/Logs/DiagnosticReports -name 'Hevalo*.ips' -exec mv {} . \; 2>/dev/null
  limit 60 xcrun simctl spawn "$phone" log show --last 3m --style compact --predicate 'process == "Hevalo" AND (messageType == error OR messageType == fault OR eventMessage CONTAINS "Attempt to present")' 2>/dev/null | tail -200 >"$1-phone.log"
}
# bring_back <flow>: the simulated phone itself went away during a flow. Keeps what the machine says of it, and starts it again.
bring_back() { limit 300 xcrun simctl bootstatus "$phone" -b >"$1-gone.txt" 2>&1; }
