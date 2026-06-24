#!/bin/bash

# Setup script for Sanskrit OCR Integration
# This script sets up the Python environment and checks dependencies

set -e

echo "🕉️  Sanskrit Manuscript OCR Integration Setup"
echo "=============================================="
echo ""

# Check if Python is installed
if ! command -v python3 &> /dev/null && ! command -v python &> /dev/null; then
    echo "❌ Python is not installed. Please install Python 3.8 or higher."
    exit 1
fi

PYTHON_CMD=$(command -v python3 || command -v python)
echo "✅ Python found: $PYTHON_CMD"

# Get Python version
PYTHON_VERSION=$($PYTHON_CMD --version 2>&1 | awk '{print $2}')
echo "   Version: $PYTHON_VERSION"
echo ""

# Navigate to sanskrit-ocr directory
cd sanskrit-ocr

# Check if virtual environment exists
if [ ! -d ".venv" ]; then
    echo "📦 Creating Python virtual environment..."
    $PYTHON_CMD -m venv .venv
    echo "✅ Virtual environment created"
else
    echo "✅ Virtual environment already exists"
fi

# Activate virtual environment
echo "🔌 Activating virtual environment..."
if [[ "$OSTYPE" == "msys" || "$OSTYPE" == "win32" ]]; then
    source .venv/Scripts/activate
else
    source .venv/bin/activate
fi

# Install dependencies
echo "📚 Installing Python dependencies..."
pip install --upgrade pip
pip install -r requirements.txt

echo "✅ Python dependencies installed"
echo ""

# Check for .env file
if [ ! -f ".env" ]; then
    echo "⚠️  .env file not found. Creating template..."
    echo "GEMINI_API_KEY=your_gemini_api_key_here" > .env
    echo "⚙️  Please edit sanskrit-ocr/.env and add your Gemini API key"
    echo "   Get your key from: https://aistudio.google.com/app/apikey"
else
    if grep -q "your_gemini_api_key_here" .env; then
        echo "⚠️  Please update GEMINI_API_KEY in sanskrit-ocr/.env"
        echo "   Get your key from: https://aistudio.google.com/app/apikey"
    else
        echo "✅ .env file exists with API key"
    fi
fi

echo ""
echo "=============================================="
echo "🎉 Setup Complete!"
echo ""
echo "Next steps:"
echo "  1. Ensure GEMINI_API_KEY is set in sanskrit-ocr/.env"
echo "  2. Run database migration:"
echo "     pnpm --filter @workspace/db run push"
echo "  3. (Optional) Regenerate API types:"
echo "     pnpm --filter @workspace/api-spec run codegen"
echo "  4. Start the API server:"
echo "     pnpm --filter @workspace/api-server run dev"
echo "  5. Start the frontend:"
echo "     pnpm --filter @workspace/sanskrit-manuscript run dev"
echo ""
echo "For detailed documentation, see OCR_INTEGRATION_CHANGELOG.md"
