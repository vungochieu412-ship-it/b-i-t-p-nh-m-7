@echo off
echo ===================================================
echo   Starting Preda Kicks AI Invoice Agent Service
echo   Listening on http://localhost:5679
echo ===================================================

cd /d "%~dp0\.."
call node tools/preda-invoice-agent.js
pause

