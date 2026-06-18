#!/bin/bash
# ElectroSim services supervisor — keeps Next.js dev + Python uvicorn alive.
# The Kata sandbox OOM-reaper occasionally kills one process during the other's
# memory spike; this supervisor restarts whichever dies within ~2s.
#
# Usage:  setsid bash /home/z/my-project/start-services.sh &
# Logs:   /home/z/my-project/dev.log  (next)
#         /home/z/my-project/.zscripts/mini-service-python-api.log (uvicorn)

set -u
cd /home/z/my-project

NEXT_PORT=3000
PY_PORT=8000
NEXT_LOG=/home/z/my-project/dev.log
PY_LOG=/home/z/my-project/.zscripts/mini-service-python-api.log
mkdir -p /home/z/my-project/.zscripts

next_pid=""
py_pid=""

start_next() {
  rm -rf /home/z/my-project/.next
  : > "$NEXT_LOG"
  NEXT_TELEMETRY_DISABLED=1 exec node_modules/.bin/next dev --webpack -p "$NEXT_PORT" >> "$NEXT_LOG" 2>&1 &
  next_pid=$!
  echo "[supervisor] next dev started (pid $next_pid) at $(date +%T)"
}

start_py() {
  : > "$PY_LOG"
  exec /home/z/.venv/bin/uvicorn python_api.main:app --host 0.0.0.0 --port "$PY_PORT" >> "$PY_LOG" 2>&1 &
  py_pid=$!
  echo "[supervisor] uvicorn started (pid $py_pid) at $(date +%T)"
}

start_next
start_py
sleep 6

while true; do
  if ! kill -0 "$next_pid" 2>/dev/null; then
    echo "[supervisor] next died, restarting at $(date +%T)"
    start_next
    sleep 4
  fi
  if ! kill -0 "$py_pid" 2>/dev/null; then
    echo "[supervisor] uvicorn died, restarting at $(date +%T)"
    start_py
    sleep 3
  fi
  sleep 2
done
