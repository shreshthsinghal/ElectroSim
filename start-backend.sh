#!/bin/bash
# Supervisor: keeps uvicorn alive even if OOM-killed.
cd /home/z/my-project
while true; do
  /home/z/.venv/bin/uvicorn python_api.main:app --host 0.0.0.0 --port 8000 --workers 1 >> /home/z/my-project/.zscripts/mini-service-python-api.log 2>&1
  echo "[$(date)] uvicorn exited (code $?), restarting in 2s..." >> /home/z/my-project/.zscripts/mini-service-python-api.log
  sleep 2
done
