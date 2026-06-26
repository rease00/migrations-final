# Model Benchmark Runner
# Tests all OpenCode models for latency, throughput, quality, and tool calling

$ErrorActionPreference = "Stop"

Write-Host "🚀 Model Benchmark Runner" -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray

# Check if API key is set
if (-not $env:OPENCODE_API_KEY) {
    Write-Host "⚠️  OPENCODE_API_KEY not set." -ForegroundColor Yellow
    
    # Try to read from VS Code settings
    $settingsPath = Join-Path $env:APPDATA "Code\User\chatLanguageModels.json"
    if (Test-Path $settingsPath) {
        $settings = Get-Content $settingsPath | ConvertFrom-Json
        $opencode = $settings | Where-Object { $_.name -eq "opencode" }
        
        if ($opencode -and $opencode.apiKey) {
            if ($opencode.apiKey -match '^\$\{input:') {
                Write-Host "   API key is a VS Code secret reference." -ForegroundColor Yellow
                Write-Host "   To get your API key:" -ForegroundColor Yellow
                Write-Host "   1. Open VS Code Settings (Ctrl+,)" -ForegroundColor White
                Write-Host "   2. Search for 'OpenCode'" -ForegroundColor White
                Write-Host "   3. Find the API Key field" -ForegroundColor White
                Write-Host "   4. Copy the key and run:" -ForegroundColor White
                Write-Host '   $env:OPENCODE_API_KEY = "your-key-here"' -ForegroundColor Green
                Write-Host "   .\scripts\run-benchmark.ps1" -ForegroundColor Green
            } else {
                Write-Host "   Found key in settings, using it..." -ForegroundColor Green
                $env:OPENCODE_API_KEY = $opencode.apiKey
            }
        }
    }
    
    if (-not $env:OPENCODE_API_KEY) {
        Write-Host ""
        Write-Host "❌ No API key available. Please set OPENCODE_API_KEY environment variable." -ForegroundColor Red
        exit 1
    }
}

# Run the benchmark with proper Node.js flags
Write-Host ""
Write-Host "Running benchmark with V8 optimizations..." -ForegroundColor Cyan
Write-Host ""

node --max-old-space-size=8192 scripts/benchmark-models.mjs
