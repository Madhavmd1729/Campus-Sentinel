@echo off
setlocal

rem Resolve the AI service relative to this project so the folder is portable.
set "PROJECT_DIR=%~dp0"
set "AI_DIR=%PROJECT_DIR%ai-service"

if not exist "%AI_DIR%\api\main.py" (
    echo ERROR: Could not find the Campus Sentinel AI service:
    echo %AI_DIR%
    pause
    exit /b 1
)

if not exist "%AI_DIR%\.venv\Scripts\activate.bat" (
    echo ERROR: Python virtual environment not found.
    echo Create it inside: %AI_DIR%\.venv
    pause
    exit /b 1
)

cd /d "%AI_DIR%"
call .venv\Scripts\activate.bat

echo.
echo Starting Campus Sentinel AI Service...
echo API: http://127.0.0.1:8000
echo API documentation: http://127.0.0.1:8000/docs
echo Keep this window open while using Campus Sentinel.
echo.

python -m uvicorn api.main:app --host 127.0.0.1 --port 8000

echo.
echo AI service has stopped.
pause
