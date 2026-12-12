$base = "http://localhost:8001"
$ErrorActionPreference = "Continue"

Write-Host "=== CLIMAGUARD Telegram Integration Verification ===" -ForegroundColor Cyan

# Step 1: Admin login
Write-Host "`n[1] Admin login..." -ForegroundColor Yellow
$loginBody = @{ email = "admin@climaguard.demo"; password = "AdminDemo2026!" } | ConvertTo-Json
$login = Invoke-RestMethod -Uri "$base/api/v1/auth/login" -Method Post -Body $loginBody -ContentType "application/json" -TimeoutSec 15
Write-Host "    Admin logged in: $($login.user.role)" -ForegroundColor Green
$hdr = @{ Authorization = "Bearer $($login.access_token)" }

# Step 2: Telegram status
Write-Host "`n[2] Telegram bot status..." -ForegroundColor Yellow
$status = Invoke-RestMethod -Uri "$base/api/v1/telegram/status" -Headers $hdr -TimeoutSec 15
Write-Host "    configured: $($status.configured)" -ForegroundColor $(if ($status.configured) { "Green" } else { "Red" })
Write-Host "    connected:  $($status.connected)" -ForegroundColor $(if ($status.connected) { "Green" } else { "Yellow" })
if ($status.bot_name) { Write-Host "    bot name:   $($status.bot_name)" -ForegroundColor Green }
if ($status.bot_username) { Write-Host "    username:   $($status.bot_username)" -ForegroundColor Green }

# Step 3: Webhook test with Mumbai weather
Write-Host "`n[3] Simulating /start command from Telegram..." -ForegroundColor Yellow
$update = @{
  update_id = 1
  message = @{
    message_id = 1
    from = @{ id = 999999; first_name = "Test"; is_bot = $false }
    chat = @{ id = 999999; type = "private" }
    date = [int][double]::Parse((Get-Date -UFormat %s))
    text = "/start"
  }
} | ConvertTo-Json -Depth 5

$webhook = Invoke-RestMethod -Uri "$base/api/v1/telegram/webhook" -Method Post -Body $update -ContentType "application/json" -TimeoutSec 15
Write-Host "    Webhook accepted: $($webhook.ok)" -ForegroundColor Green

# Step 4: Simulate /weather
Write-Host "`n[4] Simulating /weather command..." -ForegroundColor Yellow
$weatherUpdate = @{
  update_id = 2
  message = @{
    message_id = 2
    from = @{ id = 999999; first_name = "Test"; is_bot = $false }
    chat = @{ id = 999999; type = "private" }
    date = [int][double]::Parse((Get-Date -UFormat %s))
    text = "/weather"
  }
} | ConvertTo-Json -Depth 5
$wr = Invoke-RestMethod -Uri "$base/api/v1/telegram/webhook" -Method Post -Body $weatherUpdate -ContentType "application/json" -TimeoutSec 15
Write-Host "    /weather update accepted: $($wr.ok)" -ForegroundColor Green

# Step 5: Simulate /flood
Write-Host "`n[5] Simulating /flood command..." -ForegroundColor Yellow
$floodUpdate = @{
  update_id = 3
  message = @{
    message_id = 3
    from = @{ id = 999999; first_name = "Test"; is_bot = $false }
    chat = @{ id = 999999; type = "private" }
    date = [int][double]::Parse((Get-Date -UFormat %s))
    text = "/flood"
  }
} | ConvertTo-Json -Depth 5
$fr = Invoke-RestMethod -Uri "$base/api/v1/telegram/webhook" -Method Post -Body $floodUpdate -ContentType "application/json" -TimeoutSec 15
Write-Host "    /flood update accepted: $($fr.ok)" -ForegroundColor Green

# Step 6: Simulate location share
Write-Host "`n[6] Simulating Telegram location share (Guwahati)..." -ForegroundColor Yellow
$locUpdate = @{
  update_id = 4
  message = @{
    message_id = 4
    from = @{ id = 999999; first_name = "Test"; is_bot = $false }
    chat = @{ id = 999999; type = "private" }
    date = [int][double]::Parse((Get-Date -UFormat %s))
    location = @{ latitude = 26.1445; longitude = 91.7362 }
  }
} | ConvertTo-Json -Depth 5
$lr = Invoke-RestMethod -Uri "$base/api/v1/telegram/webhook" -Method Post -Body $locUpdate -ContentType "application/json" -TimeoutSec 15
Write-Host "    Location update accepted: $($lr.ok)" -ForegroundColor Green

# Step 7: Simulate Hindi message
Write-Host "`n[7] Simulating Hindi weather query..." -ForegroundColor Yellow
$hiUpdate = @{
  update_id = 5
  message = @{
    message_id = 5
    from = @{ id = 888888; first_name = "Hindi User"; is_bot = $false }
    chat = @{ id = 888888; type = "private" }
    date = [int][double]::Parse((Get-Date -UFormat %s))
    text = "/weather"
  }
} | ConvertTo-Json -Depth 5
# First send a Hindi text to set language
$hiLangUpdate = @{
  update_id = 6
  message = @{
    message_id = 6
    from = @{ id = 888888; first_name = "Hindi User"; is_bot = $false }
    chat = @{ id = 888888; type = "private" }
    date = [int][double]::Parse((Get-Date -UFormat %s))
    text = "मौसम"
  }
} | ConvertTo-Json -Depth 5
$hlr = Invoke-RestMethod -Uri "$base/api/v1/telegram/webhook" -Method Post -Body $hiLangUpdate -ContentType "application/json" -TimeoutSec 15
Write-Host "    Hindi query accepted: $($hlr.ok)" -ForegroundColor Green

# Step 8: Check messages_processed count updated
Start-Sleep -Seconds 3
$status2 = Invoke-RestMethod -Uri "$base/api/v1/telegram/status" -Headers $hdr -TimeoutSec 15
Write-Host "`n[8] Messages processed: $($status2.messages_processed)" -ForegroundColor Green

Write-Host "`n=== Telegram Verification Complete ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "Now test live with @climovaBot on Telegram:" -ForegroundColor White
Write-Host "  /start  — Welcome message" -ForegroundColor Gray
Write-Host "  /weather  — Live Mumbai weather" -ForegroundColor Gray
Write-Host "  /flood  — Flood risk" -ForegroundColor Gray
Write-Host "  /heat  — Heat risk" -ForegroundColor Gray
Write-Host "  Share your location  — Location-specific weather + risk" -ForegroundColor Gray
Write-Host "  'मौसम' or 'বানপানী'  — Hindi/Assamese auto-detection" -ForegroundColor Gray
