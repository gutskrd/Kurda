# limit <seconds> <command…>: runs one program and ends it when it takes longer. A hung simulator never ends by itself.
limit() { perl -e 'alarm shift; exec @ARGV or exit 127' "$@"; }
