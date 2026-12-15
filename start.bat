@echo off
rem ============================================================
rem  ゆっくり実況 launcher
rem   - start local server (for PC/phone/tablet access) in a new window
rem   - start Remotion Studio (localhost preview) in a new window
rem   - start Claude Code in this folder
rem ============================================================

cd /d "%~dp0"

rem pull latest changes (synopsis/script written from phone) before starting
echo [start.bat] git pull で最新を取得しています...
git pull
if errorlevel 1 (
    echo [start.bat] git pull に失敗しました。内容を確認してください。
    pause
)

rem start local server in a separate window (shows the phone-access URL)
rem start "とっくん算数 server" "%~dp0スマホでみる.bat"

rem start Remotion Studio in a separate window (opens the localhost preview)
rem start "Remotion Studio" cmd /k "cd /d "%~dp0remotion" && npx remotion studio"

rem start Claude Code in this folder (interactive in this window)
claude

rem uncomment the next line to keep the window open after Claude exits
rem pause
