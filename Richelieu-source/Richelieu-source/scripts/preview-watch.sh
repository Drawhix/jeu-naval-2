#!/bin/sh
# Relance l'aperçu s'il ne répond plus. Ne bloque pas le démarrage.
cd /workspace
lock=/tmp/preview-watch.pid
if [ -f "$lock" ]; then
  old=$(cat "$lock" 2>/dev/null || true)
  if [ -n "$old" ] && kill -0 "$old" 2>/dev/null; then
    exit 0
  fi
fi
echo $$ > "$lock"

alive() {
  curl -sf -o /dev/null --max-time 8 http://127.0.0.1:8080/
}

fails=0
while true; do
  if alive; then
    fails=0
  else
    fails=$((fails + 1))
    if [ "$fails" -ge 2 ]; then
      for p in /proc/[0-9]*; do
        cmd=$(tr '\0' ' ' < "$p/cmdline" 2>/dev/null || true)
        case "$cmd" in
          *"vite dev"*) kill "$(basename "$p")" 2>/dev/null || true ;;
        esac
      done
      sleep 1
      for p in /proc/[0-9]*; do
        cmd=$(tr '\0' ' ' < "$p/cmdline" 2>/dev/null || true)
        case "$cmd" in
          *"vite dev"*) kill -9 "$(basename "$p")" 2>/dev/null || true ;;
        esac
      done
      sleep 1
      if ! alive; then
        npm run dev >>/tmp/app-startup.log 2>&1 &
        i=0
        while [ "$i" -lt 40 ]; do
          alive && break
          i=$((i + 1))
          sleep 0.5
        done
      fi
      fails=0
    fi
  fi
  sleep 12
done
