#!/usr/bin/env bash
# Names the time zone in which it is about eleven in the morning now.
ahead=$((11 - 10#$(date -u +%H)))
# These zones are named the other way round: Etc/GMT-3 is three hours ahead.
if [ "$ahead" -ge 0 ]; then echo "Etc/GMT-$ahead"; else echo "Etc/GMT+$((-ahead))"; fi
