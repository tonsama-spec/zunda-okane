@echo off
rem ============================================================
rem  push launcher
rem   - commit & push までまとめて実行する(ダブルクリックだけで完了)
rem ============================================================

cd /d "%~dp0"

echo [push.bat] 現在の変更:
git status -s
echo.

set MSG=update %date% %time%

git add -A
git commit -m "%MSG%"
if errorlevel 1 (
    echo [push.bat] コミットする変更がありませんでした。push のみ行います。
)

git push
if errorlevel 1 (
    echo [push.bat] push に失敗しました。内容を確認してください。
    pause
    exit /b 1
)

echo [push.bat] 完了しました。
pause
