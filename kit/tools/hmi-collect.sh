#!/bin/sh
# hmi-collect.sh - pack the HMI scan inputs where the fa_weather app can reach them.
# Run as root over SSH:   sh /tmp/hmi-collect.sh
# Read-only for the system: writes only /tmp/hmi-collect*, the app's own data dir and
# (if one is mounted writable) a USB stick. Change nothing else, restart nothing.
set -u
TS=$(date +%Y%m%d-%H%M%S)
OUT=/tmp/hmi-collect
mkdir -p "$OUT"

# the fa_weather app's own dirs: its data dir is what the app itself can read, and the
# app's "Report" button exports from there
APPDATA=""
for d in /var/opt/public/oap/oap_*/data /var/opt/oap/oap_*/data; do
    [ -f "$d/fa_weather.log" ] && APPDATA="$d"
done
APPSRC="${APPDATA%/data}/source/javascript"
echo "== app data dir: ${APPDATA:-NOT FOUND (scan output goes only to /tmp and USB)}"

# 1. run the layout scanner right on the unit when a node binary exists (small text output)
NODE=""
for c in $(command -v node 2>/dev/null) /usr/bin/node /usr/local/bin/node; do
    [ -x "$c" ] && NODE="$c" && break
done
if [ -z "$NODE" ]; then
    NODE=$(find /usr /opt /var/opt -maxdepth 5 -type f -name node -perm -u+x 2>/dev/null | head -1)
fi
echo "== node: ${NODE:-none}"

if [ -n "$NODE" ] && [ -n "$APPSRC" ] && [ -f "$APPSRC/kit/runtime/hmi_widgets.js" ]; then
    if "$NODE" "$APPSRC/kit/runtime/hmi_widgets.js" > "$OUT/widget-layouts.txt" 2>&1; then
        "$NODE" "$APPSRC/kit/runtime/hmi_widgets.js" --template LT_Table_OnlineApps_DriveRecorderWidget > "$OUT/widget-drive-recorder.txt" 2>&1
        echo "== scanner on unit: done ($(wc -c < "$OUT/widget-layouts.txt") bytes)"
    else
        echo "== scanner failed on unit, see $OUT/widget-layouts.txt; packing raw files instead"
        rm -f "$OUT/widget-layouts.txt"
    fi
fi

# 2. pack the raw files anyway (for the scanner to run on the Mac): the binary + the .pbw
#    layout folders. Skip what is missing.
if [ -r /usr/bin/HmiMain3D ]; then
    cd /
    tar czf "$OUT/hmi-dump.tgz" usr/bin/HmiMain3D mnt/dataro/dataro1/hmi mnt/dataro/data/hmi 2>/dev/null
    echo "== packed: $(du -h "$OUT/hmi-dump.tgz" 2>/dev/null | cut -f1) (tmp; the data dir is next)"
fi

# 3. drop everything into the app's data dir (the "Report" button forwards from there)
if [ -n "$APPDATA" ]; then
    if [ -f "$OUT/hmi-dump.tgz" ]; then
        S=$(du -sm "$OUT/hmi-dump.tgz" | cut -f1)
        if [ "$S" -le 400 ]; then cp "$OUT/hmi-dump.tgz" "$APPDATA"/ ; else echo "== dump is ${S} MB, not copied into the data dir (only USB)"; fi
    fi
    cp "$OUT"/widget-*.txt "$APPDATA"/ 2>/dev/null || true
    echo "== in $APPDATA now:"
    ls -la "$APPDATA" 2>/dev/null | grep -E "widget-|hmi-" || echo "   (nothing)"
fi

# 4. USB sticks: whatever is mounted writable
awk '$3 ~ /vfat|exfat|ntfs|udf|fuseblk|sdcardfs/ && $2 ~ /^\/(media|run\/media|mnt|var\/media)/ {print $2}' /proc/mounts | while read -r m; do
    if touch "$m/.hmi_probe" 2>/dev/null; then
        rm -f "$m/.hmi_probe"
        cp "$OUT"/widget-*.txt "$OUT"/hmi-dump.tgz "$m"/ 2>/dev/null && echo "== USB writable: $m (copied)" || echo "== USB writable: $m (copy failed)"
    else
        echo "== USB mounted but read-only: $m"
    fi
done

# 5. manifest
echo "== /tmp/hmi-collect:"
ls -la "$OUT" 2>/dev/null
echo "done. Take the files from the USB stick, or press Report in the app (it sends them to"
echo "keys.report.url) - the scanner result itself may already be in the app's data dir."
