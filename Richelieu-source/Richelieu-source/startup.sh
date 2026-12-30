#!/bin/sh
set -eu
cd /workspace
node scripts/preview.mjs stop || true
if ! curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
  npm run dev >>/tmp/app-startup.log 2>&1 &
fi
watch_pid=$(cat /tmp/preview-watch.pid 2>/dev/null || true)
if [ -z "$watch_pid" ] || ! kill -0 "$watch_pid" 2>/dev/null; then
  sh /workspace/scripts/preview-watch.sh >>/tmp/preview-watch.log 2>&1 &
fi
