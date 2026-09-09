@echo off
cd /d "%~dp0"

if not exist "%~dp0node_modules" (
    echo Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo Dependency install failed.
        pause
        exit /b 1
    )
)

echo Starting RoamIQ (Backend API + Vite Frontend)...
start "RoamIQ Full-Stack Server" /D "%~dp0" cmd /k "npm run dev"

echo Waiting for RoamIQ to become ready...
for /l %%i in (1,1,30) do (
    curl.exe --silent --show-error --fail http://localhost:5173/ >nul 2>&1
    if not errorlevel 1 goto server_ready
    ping 127.0.0.1 -n 2 >nul
)

echo Could not connect to RoamIQ at http://localhost:5173/
echo Check the RoamIQ Server window for errors.
pause
exit /b 1

:server_ready
echo Opening RoamIQ in your browser...
start "" http://localhost:5173/
