@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "VENV_PY=.venv\Scripts\python.exe"
where uv.exe >nul 2>&1
if not errorlevel 1 goto use_uv

if exist "%VENV_PY%" goto use_pip
py -3.12 -V >nul 2>&1
if not errorlevel 1 (
    py -3.12 -m venv .venv
    if errorlevel 1 goto fail
    goto use_pip
)
python -c "import sys; sys.exit(sys.version_info < (3,11))" >nul 2>&1
if not errorlevel 1 (
    python -m venv .venv
    if errorlevel 1 goto fail
    goto use_pip
)
py -3 -c "import sys; sys.exit(sys.version_info < (3,11))" >nul 2>&1
if errorlevel 1 goto fail
py -3 -m venv .venv
if errorlevel 1 goto fail

:use_pip
"%VENV_PY%" -m ensurepip >nul
if errorlevel 1 goto fail
"%VENV_PY%" -m pip install -r requirements.txt
if errorlevel 1 goto fail
goto launch

:use_uv
if not exist "%VENV_PY%" (
    uv venv --python 3.12 .venv
    if errorlevel 1 goto fail
)
uv pip install --python "%VENV_PY%" -r requirements.txt
if errorlevel 1 goto fail

:launch
if not exist .env (
    copy /-Y .env.example .env >nul
    if errorlevel 1 goto fail
)
"%VENV_PY%" app.py
exit /b %errorlevel%

:fail
echo Setup failed. Check uv or Python 3.11+ and the dependency installation output.
pause
exit /b 1
