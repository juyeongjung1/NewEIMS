@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
where node.exe >nul 2>&1 || goto setup
where npm.cmd >nul 2>&1 || goto setup
if not defined EIMS_MYSQLD if exist "%ProgramFiles%\MySQL\MySQL Server 8.0\bin\mysqld.exe" set "EIMS_MYSQLD=%ProgramFiles%\MySQL\MySQL Server 8.0\bin\mysqld.exe"
if not exist "node_modules\.package-lock.json" (
  echo 初回の準備中です。必要なライブラリを取得します。
  call npm.cmd ci --ignore-scripts --no-fund --no-audit
  if errorlevel 1 goto setup
)
node.exe run.mjs
if errorlevel 1 goto check
start "" "results\index.html"
popd
exit /b 0

:setup
echo 事前準備を確認してください。手順は README.md に記載しています。
goto fail
:check
echo 自動確認を完了できなかった項目があります。上のメッセージと results 内の今回の記録を確認してください。
:fail
popd
pause
exit /b 1
