#!/bin/sh
# Times the app's cold start on the connected Android phone: stops it,
# opens it, and reads how long What's on took to be drawn with its tasks,
# as Android logs it ("Fully drawn") and as the page timed its steps. One
# launch is thrown away first, for Android's one-off work after an install.
# Usage: scripts/cold-start.sh [runs, default 10]. Run on the release build,
# with the phone awake, unlocked, plugged in and cool.
set -e
runs="${1:-10}"
app="local.regroup.planner"
adb="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
command -v "$adb" >/dev/null 2>&1 || adb="adb"

if ! "$adb" shell dumpsys power | grep -q "mWakefulness=Awake"; then
  echo "cold-start: wake and unlock the phone first" >&2
  exit 1
fi

# Milliseconds from Android's "+1s234ms" or "+745ms".
to_ms() {
  echo "$1" | sed -E 's/^\+//; s/ms$//' | awk -F's' '{ if (NF == 2) print $1 * 1000 + $2; else print $1 }'
}

one() {
  "$adb" shell am force-stop "$app"
  sleep 2
  "$adb" logcat -c
  "$adb" shell am start -n "$app/.MainActivity" >/dev/null
  i=0
  while [ "$i" -lt 40 ]; do
    log="$("$adb" logcat -d -s ActivityTaskManager:I RegroupStartup:I)"
    drawn="$(echo "$log" | grep -o "Fully drawn $app/.MainActivity: +[0-9a-z]*" | head -1 | sed 's/.*: //')"
    steps="$(echo "$log" | grep -o "page started at.*" | head -1)"
    if [ -n "$drawn" ] && [ -n "$steps" ]; then
      echo "$(to_ms "$drawn") $steps"
      return
    fi
    sleep 0.25
    i=$((i + 1))
  done
  echo "cold-start: no Fully drawn within 10 s" >&2
  exit 1
}

one >/dev/null
times=""
n=1
while [ "$n" -le "$runs" ]; do
  result="$(one)"
  ms="${result%% *}"
  echo "run $n: fully drawn ${ms} ms (${result#* })"
  times="$times $ms"
  n=$((n + 1))
done
echo "$times" | tr ' ' '\n' | grep . | sort -n | awk '{ a[NR] = $1 } END { m = (NR % 2) ? a[(NR + 1) / 2] : (a[NR / 2] + a[NR / 2 + 1]) / 2; printf "median %d ms, slowest %d ms, of %d runs\n", m, a[NR], NR }'
