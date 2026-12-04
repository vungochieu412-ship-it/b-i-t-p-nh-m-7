@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Can cai Node.js 24 tro len truoc khi mo Preda Content Pilot.
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
  echo Vui long cap nhat Node.js len phien ban 24 tro len.
  pause
  exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
