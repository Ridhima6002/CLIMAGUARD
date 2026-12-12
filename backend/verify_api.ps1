# CLIMAGUARD end-to-end API verification
$ErrorActionPreference = "Stop"
$base = "http://localhost:8001"

Write-Host "`n=== 1. Health ===" -ForegroundColor Cyan
$h = Invoke-RestMethod -Uri "$base/api/health" -TimeoutSec 15
Write-Host "status: $($h.status), app: $($h.app)" -ForegroundColor Green

Write-Host "`n=== 2. Weather (live Open-Meteo) ===" -ForegroundColor Cyan
$w = Invoke-RestMethod -Uri "$base/api/v1/weather/current" -TimeoutSec 40
Write-Host "temp: $($w.observation.temperature_c)C, source: $($w.source)" -ForegroundColor Green

Write-Host "`n=== 3. Risk assessment ===" -ForegroundColor Cyan
$r = Invoke-RestMethod -Uri "$base/api/v1/weather/risk" -TimeoutSec 40
Write-Host "flood: $($r.flood_risk.overall_risk.value)/100 ($($r.flood_risk.overall_risk.level)), heat: $($r.heat_risk.overall_risk.value)/100 ($($r.heat_risk.overall_risk.level))" -ForegroundColor Green

Write-Host "`n=== 4. Admin login ===" -ForegroundColor Cyan
$loginBody = @{ email = "admin@climaguard.demo"; password = "AdminDemo2026!" } | ConvertTo-Json
$login = Invoke-RestMethod -Uri "$base/api/v1/auth/login" -Method Post -Body $loginBody -ContentType "application/json" -TimeoutSec 15
Write-Host "role: $($login.user.role)" -ForegroundColor Green
$tok = $login.access_token
$hdr = @{ Authorization = "Bearer $tok" }

Write-Host "`n=== 5. Auth /me ===" -ForegroundColor Cyan
$me = Invoke-RestMethod -Uri "$base/api/v1/auth/me" -Headers $hdr -TimeoutSec 15
Write-Host "user: $($me.display_name) ($($me.role))" -ForegroundColor Green

Write-Host "`n=== 6. Facilities (seeded) ===" -ForegroundColor Cyan
$fac = Invoke-RestMethod -Uri "$base/api/v1/facilities/" -TimeoutSec 15
Write-Host "count: $($fac.count)" -ForegroundColor Green

Write-Host "`n=== 7. Incident submission ===" -ForegroundColor Cyan
$incBody = @{ category = "waterlogging"; description = "Verification waterlogging report near Sion station east exit."; data_consent = $true } | ConvertTo-Json
$inc = Invoke-RestMethod -Uri "$base/api/v1/incidents/" -Method Post -Body $incBody -ContentType "application/json" -TimeoutSec 15
$ref = $inc.reference_code
Write-Host "ref: CG-$ref, status: $($inc.status)" -ForegroundColor Green

Write-Host "`n=== 8. Incident tracking ===" -ForegroundColor Cyan
$track = Invoke-RestMethod -Uri "$base/api/v1/incidents/track/$ref" -TimeoutSec 15
Write-Host "tracked status: $($track.status)" -ForegroundColor Green

Write-Host "`n=== 9. Admin incident list + status advance ===" -ForegroundColor Cyan
$list = Invoke-RestMethod -Uri "$base/api/v1/incidents/admin/list" -Headers $hdr -TimeoutSec 15
$first = $list.incidents[0]
Write-Host "admin sees $($list.count) incident(s)" -ForegroundColor Green
$stBody = @{ new_status = "acknowledged"; note = "verified by test" } | ConvertTo-Json
$upd = Invoke-RestMethod -Uri "$base/api/v1/incidents/admin/$($first.id)/status" -Method Patch -Body $stBody -ContentType "application/json" -Headers $hdr -TimeoutSec 15
Write-Host "incident now: $($upd.status)" -ForegroundColor Green

Write-Host "`n=== 10. Alert lifecycle: draft -> published ===" -ForegroundColor Cyan
$alertBody = @{ title = "Heavy Rainfall Advisory - Mumbai (Verification)"; message = "Verification advisory derived from prototype risk assessment."; hazard_type = "flood"; severity = "advisory"; source = "platform_advisory"; affected_area_ids = @("kurla"); affected_area_names = @("Kurla"); is_simulation = $false } | ConvertTo-Json
$alert = Invoke-RestMethod -Uri "$base/api/v1/alerts/" -Method Post -Body $alertBody -ContentType "application/json" -Headers $hdr -TimeoutSec 15
Write-Host "created draft: $($alert.status)" -ForegroundColor Green
foreach ($s in @("reviewed", "approved", "published")) {
    $st = @{ new_status = $s; note = "verification transition" } | ConvertTo-Json
    $upd = Invoke-RestMethod -Uri "$base/api/v1/alerts/$($alert.id)/status" -Method Patch -Body $st -ContentType "application/json" -Headers $hdr -TimeoutSec 15
    Write-Host "alert -> $($upd.status)" -ForegroundColor Green
}

Write-Host "`n=== 11. Published alerts (public) ===" -ForegroundColor Cyan
$pub = Invoke-RestMethod -Uri "$base/api/v1/alerts/" -TimeoutSec 15
Write-Host "published alerts: $($pub.count)" -ForegroundColor Green

Write-Host "`n=== 12. Responder login + assignments ===" -ForegroundColor Cyan
$rBody = @{ email = "responder1@climaguard.demo"; password = "Responder2026!" } | ConvertTo-Json
$rLogin = Invoke-RestMethod -Uri "$base/api/v1/auth/login" -Method Post -Body $rBody -ContentType "application/json" -TimeoutSec 15
$rHdr = @{ Authorization = "Bearer $($rLogin.access_token)" }
$assign = Invoke-RestMethod -Uri "$base/api/v1/responders/my/assignments" -Headers $rHdr -TimeoutSec 15
Write-Host "responder sees $($assign.count) assignment(s), pending: $($assign.pending_acceptance)" -ForegroundColor Green

Write-Host "`n=== 13. Analytics: source health ===" -ForegroundColor Cyan
$src = Invoke-RestMethod -Uri "$base/api/v1/analytics/sources/health" -TimeoutSec 15
Write-Host "registered sources: $($src.sources.Count)" -ForegroundColor Green

Write-Host "`n===============================" -ForegroundColor Cyan
Write-Host "ALL CHECKS COMPLETED" -ForegroundColor Green
Write-Host "===============================" -ForegroundColor Cyan
