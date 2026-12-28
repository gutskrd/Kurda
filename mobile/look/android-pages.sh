#!/usr/bin/env bash
# Whether the built app starts on phones whose memory comes in pages of 16 kB, which the store asks of every update: each
# library in it has to be laid out for them, and so has its place in the file.
set -euo pipefail

libraries=$(mktemp -d)
trap 'rm -rf "$libraries"' EXIT
unzip -q "$LOOK_APP" 'lib/*' -d "$libraries"

small=0
count=0
while IFS= read -r library; do
  count=$((count + 1))
  while IFS= read -r align; do
    if ((align < 0x4000)); then
      echo "laid out for smaller pages ($align): ${library#"$libraries"/}"
      small=1
      break
    fi
  done < <(readelf -lW "$library" | awk '$1 == "LOAD" { print $NF }')
done < <(find "$libraries" -name '*.so' | sort)
((count > 0)) || { echo 'no libraries in the app'; exit 1; }
echo "$count libraries looked at"

tools=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 | sort -V | tail -n 1)
"$tools/zipalign" -c -P 16 4 "$LOOK_APP" || { echo 'a library lies off its place in the file'; small=1; }
exit "$small"
