# CLIMAGUARD Backend Launcher

$backendDir = Join-Path $PSScriptRoot "backend"
Set-Location $backendDir

Write-Host "Working directory: $backendDir" -ForegroundColor Cyan

# Create virtual environment if missing
if (-not (Test-Path ".venv")) {
    Write-Host "Creating virtual environment..." -ForegroundColor Yellow
    python -m venv .venv
}

# Activate environment
Write-Host "Activating virtual environment..." -ForegroundColor Yellow
& ".venv\Scripts\Activate.ps1"

# Upgrade pip
python -m pip install --upgrade pip --quiet

# Install dependencies
Write-Host "Installing dependencies..." -ForegroundColor Yellow
python -m pip install -r requirements.txt

# Setup environment file
if (-not (Test-Path ".env")) {
    if (Test-Path "..\.env") {
        Copy-Item "..\.env" ".env"
        Write-Host "Copied .env from project root" -ForegroundColor Green
    }
    elseif (Test-Path "..\.env.example") {
        Copy-Item "..\.env.example" ".env"
        Write-Host "Created .env from example" -ForegroundColor Yellow
    }
    else {
        Write-Host "Warning: No environment file found" -ForegroundColor Yellow
    }
}

# Start backend
Write-Host ""
Write-Host "Starting CLIMAGUARD backend..." -ForegroundColor Green
Write-Host "API docs: http://localhost:8001/api/docs" -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop" -ForegroundColor Gray
Write-Host ""

uvicorn app.main:app --reload --reload-dir app --host 0.0.0.0 --port 8001
