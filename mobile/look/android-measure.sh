# What the speed tests ask of the emulated phone once `on-android.sh` knows it: memory, work, late frames and traces. Each
# keeps all the phone says in the folder it is called from.

# held: the memory it holds now, in MB.
held() { on_phone dumpsys meminfo "$hevalo" | awk '/TOTAL PSS:/ { printf "%d", $3 / 1024; exit }'; }

# holders <when>: what that memory is, in MB, with how many views and pictures are alive. All the phone says of it is kept.
asked=0
holders() {
  local kept="memory-$((asked += 1)).txt"
  on_phone dumpsys meminfo "$hevalo" | tr -d '\r' >"$kept"
  awk -v when="$1" '
    /App Summary/ { summary = 1 }
    summary && /^ *(Java Heap|Native Heap|Code|Stack|Graphics|Private Other|System):/ {
      name = $0; sub(/^ */, "", name); sub(/:.*/, "", name); mb = $0; sub(/^[^:]*: */, "", mb)
      parts = parts sprintf("%s%s %d", parts ? ", " : "", tolower(name), mb / 1024)
    }
    /TOTAL PSS:/ { total = $3 / 1024 }
    / Views:/ { views = $0; sub(/.* Views: */, "", views); views += 0 }
    /Bitmap \(/ { bitmaps = $0; sub(/.*\): */, "", bitmaps); split(bitmaps, b, " "); pictures += b[1]; room += b[2] / 1024 }
    END { printf "memory, %s: %d MB: %s; %d views, %d pictures in %d MB\n", when, total, parts, views, pictures, room }' "$kept"
}

# worked: how long the app's own code has been at work since it was opened, and the phone's main thread for it, in ms.
worked() {
  on_phone "pid=\$(pidof $hevalo); echo \$pid; cat /proc/\$pid/task/*/stat" | tr -d '\r' | awk '
    NR == 1 { pid = $1; next }
    { thread = $1; named = $0; sub(/^.*\) /, ""); ms = ($12 + $13) * 10 }
    thread == pid { main += ms }
    named ~ /\(mqt.*js\)/ { code += ms }
    END { print code + 0, main + 0 }'
}

# smooth <words> <commands…>: does it, then says how long the phone's main thread worked on each frame meanwhile. Longer than
# 16 ms and a frame is late. What the picture chip does is left out: this phone has none. All the phone says of it is kept.
# Last, what it took in all: the less both threads work for it, the less it costs an old phone and its battery.
turn=0
smooth() {
  local kept="pace-$((turn += 1)).txt" before after
  on_phone dumpsys gfxinfo "$hevalo" reset >/dev/null
  before=$(worked)
  "${@:2}" >/dev/null 2>&1
  after=$(worked)
  on_phone dumpsys gfxinfo "$hevalo" framestats | tr -d '\r' >"$kept"
  awk -F, -v what="$1" -v held="$(held)" -v took="$(awk '{ print "its own code took " $3 - $1 " ms, the main thread " $4 - $2 }' <<<"$before $after")" '
    /Total frames rendered:/ && !drawn { drawn = $0; sub(/.*: */, "", drawn) }
    /Number Slow UI thread:/ && !slow { slow = $0; sub(/.*: */, "", slow) }
    /Flags,/ { for (i = 1; i <= NF; i++) { if ($i == "HandleInputStart") from = i; if ($i == "SyncQueued") to = i } next }
    # The first picture of a window (1) and one that was not drawn after all (8) say nothing of a swipe.
    from && NF >= to && int($1 % 2) == 0 && $1 < 8 && $to > $from && !seen[$from]++ { ms[++n] = ($to - $from) / 1000000 }
    END {
      for (i = 2; i <= n; i++) for (j = i; j > 1 && ms[j] > ms[j - 1]; j--) { t = ms[j]; ms[j] = ms[j - 1]; ms[j - 1] = t }
      for (i = 1; i <= n; i++) { all += ms[i]; late += ms[i] > 16 }
      printf "smooth, %s: %d frames, %d late, the slowest %.0f, %.0f and %.0f ms, %.1f ms each; of all %s drawn %s were slow; holds %d MB; %s\n", what, n, late, ms[1], ms[2], ms[3], n ? all / n : 0, drawn, slow, held, took
    }' "$kept"
}

# traced <name> <milliseconds> <commands…>: does it while the phone's own tracer writes down which thread works when and what
# it is busy with, kept as <name>.pftrace for any trace viewer. Last, because writing it down makes the phone slower.
traced() {
  local kept="/data/misc/perfetto-traces/$1.pftrace"
  sed "s/^duration_ms: .*/duration_ms: $2/" "$look/traced.pbtxt" | limit 90 adb -s "$phone" shell perfetto -c - --txt -o "$kept" >/dev/null 2>&1 & local tracer=$!
  sleep 3
  "${@:3}"
  wait "$tracer"
  limit 60 adb -s "$phone" pull "$kept" "$1.pftrace" >/dev/null 2>&1 || echo "No trace of $1."
}

# open_link <address>: opens one of the app's own addresses, and gives the page time to stand.
open_link() { on_phone am start -a android.intent.action.VIEW -d "hevalo://$1" "$hevalo" >/dev/null 2>&1; sleep "${2:-6}"; }
