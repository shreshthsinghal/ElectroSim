#!/bin/bash
# Quick restart of both ElectroSim services. Run before verification.
cd /home/z/my-project
pkill -9 -f "next dev" 2>/dev/null
pkill -9 -f "next-server" 2>/dev/null
pkill -9 -f "uvicorn python_api" 2>/dev/null
sleep 2
rm -rf .next
: > dev.log
setsid bash -c 'cd /home/z/my-project && NEXT_TELEMETRY_DISABLED=1 exec node_modules/.bin/next dev --webpack -p 3000 > /home/z/my-project/dev.log 2>&1' < /dev/null & disown
setsid bash -c 'cd /home/z/my-project && exec /home/z/.venv/bin/uvicorn python_api.main:app --host 0.0.0.0 --port 8000 > /home/z/my-project/.zscripts/mini-service-python-api.log 2>&1' < /dev/null & disown
echo "services restarting..."
sleep 8
ss -tlnp 2>/dev/null | grep -E "3000|8000"
echo "next=$(ps aux|grep -c '[n]ext-server') uvicorn=$(ps aux|grep -c '[u]vicorn')"
