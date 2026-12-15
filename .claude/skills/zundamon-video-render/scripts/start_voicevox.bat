@echo off
REM VOICEVOX engine (run.exe) starts API on http://127.0.0.1:50021
REM Close this window to stop.
cd /d "C:\Program Files\VOICEVOX\vv-engine"
echo VOICEVOX engine starting...  (close this window to stop)
run.exe --host 127.0.0.1 --port 50021
pause
