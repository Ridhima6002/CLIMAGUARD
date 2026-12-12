$base = "http://localhost:8001"
$ErrorActionPreference = "Continue"

Write-Host "=== CLIMAGUARD Stage 7 Verification ===" -ForegroundColor Cyan

# Health
try {
  $h = Invoke-RestMethod -Uri "$base/api/health" -TimeoutSec 10
  Write-Host "HEALTH: $($h.app) v$($h.version)" -ForegroundColor Green
} catch { Write-Host "HEALTH FAIL: $_" -ForegroundColor Red }

# Geocoding API (Open-Meteo)
try {
  $g = Invoke-RestMethod -Uri "https://geocoding-api.open-meteo.com/v1/search?name=Guwahati&count=1&language=en&format=json" -TimeoutSec 15
  $r = $g.results[0]
  Write-Host "GEOCODING Guwahati: $($r.name), $($r.admin1) [$($r.latitude), $($r.longitude)]" -ForegroundColor Green
} catch { Write-Host "GEOCODING FAIL: $_" -ForegroundColor Red }

# Reverse geocoding (Nominatim)
try {
  $rev = Invoke-RestMethod -Uri "https://nominatim.openstreetmap.org/reverse?lat=19.076&lon=72.877&format=json&zoom=10" -Headers @{"User-Agent"="CLIMAGUARD/1.0"} -TimeoutSec 15
  $city = if ($rev.address.city) { $rev.address.city } else { $rev.address.town }
  Write-Host "REVERSE GEOCODE Mumbai: $city, $($rev.address.state), $($rev.address.country)" -ForegroundColor Green
} catch { Write-Host "REVERSE GEOCODE FAIL: $_" -ForegroundColor Red }

# Timezone for Jakarta via Open-Meteo
try {
  $tz = Invoke-RestMethod -Uri "https://api.open-meteo.com/v1/forecast?latitude=-6.2088&longitude=106.8456&timezone=auto&current=temperature_2m" -TimeoutSec 15
  Write-Host "TIMEZONE Jakarta: $($tz.timezone), Temp=$($tz.current.temperature_2m)C" -ForegroundColor Green
} catch { Write-Host "TIMEZONE FAIL: $_" -ForegroundColor Red }

# Weather - London via backend
try {
  $w = Invoke-RestMethod -Uri "$base/api/v1/weather/current?lat=51.5074&lng=-0.1278" -TimeoutSec 30
  Write-Host "WEATHER London: $($w.observation.temperature_c)C" -ForegroundColor Green
} catch { Write-Host "WEATHER London FAIL: $_" -ForegroundColor Red }

# Weather - Gangtok
try {
  $wg = Invoke-RestMethod -Uri "$base/api/v1/weather/current?lat=27.3314&lng=88.6138" -TimeoutSec 30
  Write-Host "WEATHER Gangtok: $($wg.observation.temperature_c)C" -ForegroundColor Green
} catch { Write-Host "WEATHER Gangtok FAIL: $_" -ForegroundColor Red }

# Risk - Dhaka
try {
  $rd = Invoke-RestMethod -Uri "$base/api/v1/weather/risk?lat=23.8103&lng=90.4125&location_id=dhaka&location_name=Dhaka" -TimeoutSec 30
  Write-Host "RISK Dhaka: flood=$($rd.flood_risk.overall_risk.level)($($rd.flood_risk.overall_risk.value)), heat=$($rd.heat_risk.overall_risk.level)($($rd.heat_risk.overall_risk.value))" -ForegroundColor Green
} catch { Write-Host "RISK Dhaka FAIL: $_" -ForegroundColor Red }

# Risk - Mumbai
try {
  $rm = Invoke-RestMethod -Uri "$base/api/v1/weather/risk?lat=19.0760&lng=72.8777&location_id=mumbai&location_name=Mumbai" -TimeoutSec 30
  Write-Host "RISK Mumbai: flood=$($rm.flood_risk.overall_risk.level), heat=$($rm.heat_risk.overall_risk.level)" -ForegroundColor Green
} catch { Write-Host "RISK Mumbai FAIL: $_" -ForegroundColor Red }

# Telegram webhook - no token (expect 503)
try {
  $tw = Invoke-WebRequest -Uri "$base/api/v1/telegram/webhook" -Method Post -Body "{}" -ContentType "application/json" -TimeoutSec 10 -SkipHttpErrorCheck
  if ($tw.StatusCode -eq 503) {
    Write-Host "TELEGRAM WEBHOOK: 503 (not configured - expected)" -ForegroundColor Green
  } else {
    Write-Host "TELEGRAM WEBHOOK: $($tw.StatusCode)" -ForegroundColor Yellow
  }
} catch { Write-Host "TELEGRAM WEBHOOK: $($_.Exception.Message.Substring(0, [Math]::Min(60, $_.Exception.Message.Length)))" -ForegroundColor Yellow }

# Admin login
try {
  $loginBody = @{ email = "admin@climaguard.demo"; password = "AdminDemo2026!" } | ConvertTo-Json
  $login = Invoke-RestMethod -Uri "$base/api/v1/auth/login" -Method Post -Body $loginBody -ContentType "application/json" -TimeoutSec 15
  Write-Host "LOGIN Admin: $($login.user.role) OK" -ForegroundColor Green
  $hdr = @{ Authorization = "Bearer $($login.access_token)" }

  # Telegram status (admin)
  try {
    $ts = Invoke-RestMethod -Uri "$base/api/v1/telegram/status" -Headers $hdr -TimeoutSec 10
    Write-Host "TELEGRAM STATUS: configured=$($ts.configured), bot=$(if ($ts.bot_name) { $ts.bot_name } else { 'not set' })" -ForegroundColor Green
  } catch { Write-Host "TELEGRAM STATUS: $_" -ForegroundColor Red }
} catch { Write-Host "LOGIN FAIL: $_" -ForegroundColor Red }

# Incident submit
try {
  $incBody = @{ category = "waterlogging"; description = "Stage 7 verification waterlogging report near Guwahati bus terminal area."; data_consent = $true } | ConvertTo-Json
  $inc = Invoke-RestMethod -Uri "$base/api/v1/incidents/" -Method Post -Body $incBody -ContentType "application/json" -TimeoutSec 15
  Write-Host "INCIDENT SUBMIT: ref=CG-$($inc.reference_code), status=$($inc.status)" -ForegroundColor Green
} catch { Write-Host "INCIDENT FAIL: $_" -ForegroundColor Red }

Write-Host "`n=== Verification complete ===" -ForegroundColor Cyan
