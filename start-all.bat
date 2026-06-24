@echo off
title Sanskrit Restore - Launcher
color 0A

echo.
echo  ============================================================
echo   SANSKRIT RESTORE - Starting All Services
echo  ============================================================
echo.
echo   UI        --> http://localhost:5174
echo   API Server --> http://localhost:8082
echo   RAG        --> http://127.0.0.1:8000
echo  ============================================================
echo.

echo [1/3] Starting UI (Vite Dev Server) on port 5174...
start "Sanskrit UI :5174" cmd /k "cd /d D:\Sanskrit-Restore\artifacts\sanskrit-manuscript && set PORT=5174 && set BASE_PATH=/ && npx vite --config vite.config.ts --host 0.0.0.0 --port 5174"

timeout /t 2 /nobreak >nul

echo [2/3] Starting API Server on port 8082...
start "Sanskrit API :8082" cmd /k "cd /d D:\Sanskrit-Restore\artifacts\api-server && set PORT=8082 && set BASE_PATH=/ && set NODE_ENV=development && node ./build.mjs && node --enable-source-maps ./dist/index.mjs"

timeout /t 2 /nobreak >nul

echo [3/3] Starting RAG Knowledge Graph on port 8000...
start "Sanskrit RAG :8000" cmd /k "cd /d D:\Sanskrit-Restore\SANS_RAG && D:\Sanskrit-Restore\SANS_RAG\venv\Scripts\uvicorn.exe api:app --host 127.0.0.1 --port 8000 --reload"

echo.
echo  All services launching in separate windows!
echo.
echo   UI        -> http://localhost:5174
echo   API Server -> http://localhost:8082
echo   RAG        -> http://127.0.0.1:8000
echo.
echo  Press any key to close this launcher...
pause >nul
