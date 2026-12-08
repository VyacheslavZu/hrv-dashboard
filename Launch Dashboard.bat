@echo off
setlocal
set "PROJECT_DIR=%~dp0"
title Cardio Dashboard Launcher

where uv >nul 2>nul
if errorlevel 1 goto :prompt_install
goto :have_uv

:prompt_install
echo.
echo This dashboard needs "uv" (a Python package manager) to run its backend,
echo and it wasn't found on this computer.
echo.
echo With your permission, this launcher can install it now by running the
echo official installer from astral.sh (the maintainers of uv):
echo   powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 ^| iex"
echo.
choice /M "Install uv now"
if errorlevel 2 goto :declined
if errorlevel 1 goto :do_install

:declined
echo.
echo OK, not installing. uv is required to run this dashboard, so exiting.
pause
exit /b 1

:do_install
echo.
echo Installing uv ...
powershell -NoProfile -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"

rem The installer updates this user's permanent PATH, but this already-running
rem window won't see that change until a new session starts -- so also add
rem uv's default install location to THIS session's PATH directly.
set "PATH=%USERPROFILE%\.local\bin;%PATH%"

where uv >nul 2>nul
if errorlevel 1 goto :install_failed

echo.
echo uv installed successfully.
echo.
goto :have_uv

:install_failed
echo.
echo Installation did not complete, or "uv" still isn't available.
echo Try installing it manually - see:
echo   https://docs.astral.sh/uv/getting-started/installation/
echo then re-run this file.
pause
exit /b 1

:have_uv
if exist "%PROJECT_DIR%Python\.venv" goto :skip_setup

echo First-time setup: installing Python dependencies with uv...
echo (this needs internet access and only happens once on this machine)
cd /d "%PROJECT_DIR%Python"
uv sync
if errorlevel 1 goto :setup_failed
cd /d "%PROJECT_DIR%"
echo Setup complete.
echo.

:skip_setup
echo Starting backend (uv run fastapi dev web.py)...
start "Cardio Backend" cmd /k "cd /d "%PROJECT_DIR%Python" && uv run fastapi dev web.py"

echo Waiting for the backend to boot...
timeout /t 12 /nobreak >nul

echo Opening dashboard...
start "" "%PROJECT_DIR%index.html"

echo.
echo Done. The backend keeps running in the "Cardio Backend" window --
echo close that window (or press Ctrl+C in it) to stop the server.
timeout /t 3 >nul
goto :eof

:setup_failed
echo.
echo Setup failed. Check the error above and try again.
pause
exit /b 1
