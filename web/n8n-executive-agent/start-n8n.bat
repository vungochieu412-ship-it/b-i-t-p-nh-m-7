@echo off
echo ===================================================
echo   Starting n8n Workflow Automation Platform
echo   Executive AI Assistant (EAIA) Agent Workflow
echo ===================================================

cd /d "%~dp0"

echo [Info] Launching n8n on http://localhost:5678...
echo [Info] If this is your first time, npx will download n8n automatically.
echo.

start http://localhost:5678
call npx n8n
pause

