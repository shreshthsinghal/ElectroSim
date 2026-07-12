#!/bin/bash
# Lightweight supervisor: keeps uvicorn alive when the sandbox OOM-reaper kills it.
cd /home/z/my-project
PY_LOG=/home/z/my-project/.zscripts/mini-service-python-api.log
: > "$PY_LOG"
while true; do
  /home/z/.venv/bin/uvicorn python_api.main:app --host 0.0.0.0 --port 8000 --workers 1 >> "$PY_LOG" 2>&1
  echo "[$(date +%T)] uvicorn exited (code $?), restarting in 2s..." >> "$PY_LOG"
  sleep 2
done
