@echo off
REM Setup script for Sanskrit OCR Integration (Windows)
REM This script sets up the Python environment and checks dependencies

echo.
echo 🕉️  Sanskrit Manuscript OCR Integration Setup
echo ==============================================
echo.

REM Check if Python is installed
where python >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ Python is not installed. Please install Python 3.8 or higher.
    pause
    exit /b 1
)

echo ✅ Python found
python --version
echo.

REM Navigate to sanskrit-ocr directory
cd sanskrit-ocr

REM Check if virtual environment exists
if not exist ".venv" (
    echo 📦 Creating Python virtual environment...
    python -m venv .venv
    echo ✅ Virtual environment created
) else (
    echo ✅ Virtual environment already exists
)

REM Activate virtual environment
echo 🔌 Activating virtual environment...
call .venv\Scripts\activate.bat

REM Install dependencies
echo 📚 Installing Python dependencies...
python -m pip install --upgrade pip
pip install -r requirements.txt

echo ✅ Python dependencies installed
echo.

REM Check for .env file
if not exist ".env" (
    echo ⚠️  .env file not found. Creating template...
    echo GEMINI_API_KEY=your_gemini_api_key_here > .env
    echo ⚙️  Please edit sanskrit-ocr\.env and add your Gemini API key
    echo    Get your key from: https://aistudio.google.com/app/apikey
) else (
    findstr /C:"your_gemini_api_key_here" .env >nul
    if %errorlevel% equ 0 (
        echo ⚠️  Please update GEMINI_API_KEY in sanskrit-ocr\.env
        echo    Get your key from: https://aistudio.google.com/app/apikey
    ) else (
        echo ✅ .env file exists with API key
    )
)

echo.
echo ==============================================
echo 🎉 Setup Complete!
echo.
echo Next steps:
echo   1. Ensure GEMINI_API_KEY is set in sanskrit-ocr\.env
echo   2. Run database migration:
echo      pnpm --filter @workspace/db run push
echo   3. (Optional) Regenerate API types:
echo      pnpm --filter @workspace/api-spec run codegen
echo   4. Start the API server:
echo      pnpm --filter @workspace/api-server run dev
echo   5. Start the frontend:
echo      pnpm --filter @workspace/sanskrit-manuscript run dev
echo.
echo For detailed documentation, see OCR_INTEGRATION_CHANGELOG.md
echo.
pause
