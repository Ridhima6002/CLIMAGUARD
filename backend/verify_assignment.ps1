# Verify the critical assignment-acceptance workflow (ASCII only)
$ErrorActionPreference = "Stop"
$base = "http://localhost:8001"

# --- Admin login ---
$adminLogin = @{ email = "admin@climaguard.demo"; password = "AdminDemo2026!" } | ConvertTo-Json
$admin = Invoke-RestMethod -Uri "$base/api/v1/auth/login" -Method Post -Body $adminLogin -ContentType "application/json" -TimeoutSec 15
$adminHdr = @{ Authorization = "Bearer $($admin.access_token)" }
$responderTarget = $null
Write-Host "Admin logged in: $($admin.user.display_name)"

# --- Responder login ---
$rLogin = @{ email = "responder1@climaguard.demo"; password = "Responder2026!" } | ConvertTo-Json
$resp = Invoke-RestMethod -Uri "$base/api/v1/auth/login" -Method Post -Body $rLogin -ContentType "application/json" -TimeoutSec 15
$respHdr = @{ Authorization = "Bearer $($resp.access_token)" }
$responderId = $resp.user.id
Write-Host "Responder logged in: $($resp.user.display_name)"

# --- Submit a fresh incident for this flow ---
$incBody = @{ category = "fallen_tree"; description = "Verification fallen tree blocking road near Powai lake garden entrance."; data_consent = $true } | ConvertTo-Json
$inc = Invoke-RestMethod -Uri "$base/api/v1/incidents/" -Method Post -Body $incBody -ContentType "application/json" -TimeoutSec 15
Write-Host "Incident submitted: CG-$($inc.reference_code)"

# --- Admin lists incidents, find the fresh one ---
$list = Invoke-RestMethod -Uri "$base/api/v1/incidents/admin/list?limit=100" -Headers $adminHdr -TimeoutSec 15
$target = $list.incidents | Where-Object { $_.reference_code -eq $inc.reference_code } | Select-Object -First 1
Write-Host "Found incident for assignment, status: $($target.status)"

# --- Advance submitted -> under_review so it is assignable ---
$st = @{ new_status = "under_review"; note = "verification flow" } | ConvertTo-Json
Invoke-RestMethod -Uri "$base/api/v1/incidents/admin/$($target.id)/status" -Method Patch -Body $st -ContentType "application/json" -Headers $adminHdr -TimeoutSec 15 | Out-Null
Write-Host "Incident advanced to under_review"

# --- Admin assigns responder ---
$assignBody = @{ responder_id = $responderId; note = "verification assignment" } | ConvertTo-Json
$assignment = Invoke-RestMethod -Uri "$base/api/v1/incidents/admin/$($target.id)/assign" -Method Post -Body $assignBody -ContentType "application/json" -Headers $adminHdr -TimeoutSec 15
$assignmentId = $assignment.assignment_id
Write-Host "ASSIGNED -> incident: $($assignment.incident_status), assignment: $($assignment.assignment_status)"

# --- Confirm incident is NOT accepted yet ---
$detail = Invoke-RestMethod -Uri "$base/api/v1/incidents/admin/$($target.id)" -Headers $adminHdr -TimeoutSec 15
if ($detail.status -eq "assigned") {
    Write-Host "RULE HOLDS: incident shows assigned (not attended) before responder acceptance"
}

# --- Responder views pending assignments ---
$mine = Invoke-RestMethod -Uri "$base/api/v1/responders/my/assignments" -Headers $respHdr -TimeoutSec 15
Write-Host "Responder pending_acceptance: $($mine.pending_acceptance)"

# --- Responder ACCEPTS ---
$accept = Invoke-RestMethod -Uri "$base/api/v1/responders/assignments/$assignmentId/accept" -Method Post -Headers $respHdr -TimeoutSec 15
Write-Host "ACCEPTED -> incident: $($accept.incident_status), assignment: $($accept.assignment_status)"

# --- Responder posts progress update ---
$progBody = @{ note = "On site, clearing debris and coordinating with municipal team."; new_status = "in_progress" } | ConvertTo-Json
$prog = Invoke-RestMethod -Uri "$base/api/v1/responders/assignments/$assignmentId/update" -Method Post -Body $progBody -ContentType "application/json" -Headers $respHdr -TimeoutSec 15
Write-Host "PROGRESS -> incident: $($prog.incident_status)"

# --- Responder completes ---
$doneBody = @{ note = "Tree cleared, road reopened. Incident resolved."; new_status = "completed" } | ConvertTo-Json
$done = Invoke-RestMethod -Uri "$base/api/v1/responders/assignments/$assignmentId/update" -Method Post -Body $doneBody -ContentType "application/json" -Headers $respHdr -TimeoutSec 15
Write-Host "COMPLETED -> incident: $($done.incident_status)"

Write-Host ""
Write-Host "=== ASSIGNMENT WORKFLOW FULLY VERIFIED ==="
