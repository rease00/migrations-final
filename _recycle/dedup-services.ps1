$frontend = 'frontend\src\services'
$studio = 'apps\studio\src\services'
$landing = 'apps\landing\src\services'

Write-Host '=== TOP-LEVEL: FRONTEND vs STUDIO ===' -ForegroundColor Cyan
$feFiles = Get-ChildItem $frontend -Filter '*.ts' -File
$studioIdentical = @()
$studioDifferent = @()
foreach ($f in $feFiles) {
    $studioFile = Join-Path $studio $f.Name
    if (Test-Path $studioFile) {
        $feHash = (Get-FileHash $f.FullName -Algorithm MD5).Hash
        $stHash = (Get-FileHash $studioFile -Algorithm MD5).Hash
        if ($feHash -eq $stHash) {
            Write-Host ('  IDENTICAL: ' + $f.Name) -ForegroundColor Green
            $studioIdentical += $f.Name
        } else {
            Write-Host ('  DIFFERENT: ' + $f.Name) -ForegroundColor Yellow
            $studioDifferent += $f.Name
        }
    } else {
        Write-Host ('  STUDIO MISSING: ' + $f.Name) -ForegroundColor Gray
    }
}

Write-Host ''
Write-Host '=== TOP-LEVEL: FRONTEND vs LANDING ===' -ForegroundColor Cyan
$feFiles = Get-ChildItem $frontend -Filter '*.ts' -File
$landingIdentical = @()
$landingDifferent = @()
foreach ($f in $feFiles) {
    $landingFile = Join-Path $landing $f.Name
    if (Test-Path $landingFile) {
        $feHash = (Get-FileHash $f.FullName -Algorithm MD5).Hash
        $laHash = (Get-FileHash $landingFile -Algorithm MD5).Hash
        if ($feHash -eq $laHash) {
            Write-Host ('  IDENTICAL: ' + $f.Name) -ForegroundColor Green
            $landingIdentical += $f.Name
        } else {
            Write-Host ('  DIFFERENT: ' + $f.Name) -ForegroundColor Yellow
            $landingDifferent += $f.Name
        }
    } else {
        Write-Host ('  LANDING MISSING: ' + $f.Name) -ForegroundColor Gray
    }
}

# Check studio-only files not in frontend
Write-Host ''
Write-Host '=== STUDIO-ONLY (not in frontend) ===' -ForegroundColor Cyan
$stFiles = Get-ChildItem $studio -Filter '*.ts' -File
foreach ($f in $stFiles) {
    $feFile = Join-Path $frontend $f.Name
    if (-not (Test-Path $feFile)) {
        Write-Host ('  STUDIO-ONLY: ' + $f.Name) -ForegroundColor Red
    }
}

Write-Host ''
Write-Host '=== LANDING-ONLY (not in frontend) ===' -ForegroundColor Cyan
$laFiles = Get-ChildItem $landing -Filter '*.ts' -File
foreach ($f in $laFiles) {
    $feFile = Join-Path $frontend $f.Name
    if (-not (Test-Path $feFile)) {
        Write-Host ('  LANDING-ONLY: ' + $f.Name) -ForegroundColor Red
    }
}

# === ADMIN SUBDIRECTORY ===
Write-Host ''
Write-Host '=== ADMIN: FRONTEND vs STUDIO ===' -ForegroundColor Cyan
$feAdmin = Join-Path $frontend 'admin'
$stAdmin = Join-Path $studio 'admin'
$adminIdenticalSt = @()
$adminDifferentSt = @()
$feAdminFiles = Get-ChildItem $feAdmin -Filter '*.ts' -File
foreach ($f in $feAdminFiles) {
    $stFile = Join-Path $stAdmin $f.Name
    if (Test-Path $stFile) {
        $feHash = (Get-FileHash $f.FullName -Algorithm MD5).Hash
        $stHash = (Get-FileHash $stFile -Algorithm MD5).Hash
        if ($feHash -eq $stHash) {
            Write-Host ('  IDENTICAL: ' + $f.Name) -ForegroundColor Green
            $adminIdenticalSt += $f.Name
        } else {
            Write-Host ('  DIFFERENT: ' + $f.Name) -ForegroundColor Yellow
            $adminDifferentSt += $f.Name
        }
    } else {
        Write-Host ('  STUDIO MISSING: ' + $f.Name) -ForegroundColor Gray
    }
}

Write-Host ''
Write-Host '=== ADMIN: FRONTEND vs LANDING ===' -ForegroundColor Cyan
$laAdmin = Join-Path $landing 'admin'
$adminIdenticalLa = @()
$adminDifferentLa = @()
foreach ($f in $feAdminFiles) {
    $laFile = Join-Path $laAdmin $f.Name
    if (Test-Path $laFile) {
        $feHash = (Get-FileHash $f.FullName -Algorithm MD5).Hash
        $laHash = (Get-FileHash $laFile -Algorithm MD5).Hash
        if ($feHash -eq $laHash) {
            Write-Host ('  IDENTICAL: ' + $f.Name) -ForegroundColor Green
            $adminIdenticalLa += $f.Name
        } else {
            Write-Host ('  DIFFERENT: ' + $f.Name) -ForegroundColor Yellow
            $adminDifferentLa += $f.Name
        }
    } else {
        Write-Host ('  LANDING MISSING: ' + $f.Name) -ForegroundColor Gray
    }
}

# === GEMINI SUBDIRECTORY ===
Write-Host ''
Write-Host '=== GEMINI: FRONTEND vs STUDIO ===' -ForegroundColor Cyan
$feGem = Join-Path $frontend 'gemini'
$stGem = Join-Path $studio 'gemini'
$gemIdenticalSt = @()
$gemDifferentSt = @()
$feGemFiles = Get-ChildItem $feGem -Filter '*.ts' -File
foreach ($f in $feGemFiles) {
    $stFile = Join-Path $stGem $f.Name
    if (Test-Path $stFile) {
        $feHash = (Get-FileHash $f.FullName -Algorithm MD5).Hash
        $stHash = (Get-FileHash $stFile -Algorithm MD5).Hash
        if ($feHash -eq $stHash) {
            Write-Host ('  IDENTICAL: ' + $f.Name) -ForegroundColor Green
            $gemIdenticalSt += $f.Name
        } else {
            Write-Host ('  DIFFERENT: ' + $f.Name) -ForegroundColor Yellow
            $gemDifferentSt += $f.Name
        }
    } else {
        Write-Host ('  STUDIO MISSING: ' + $f.Name) -ForegroundColor Gray
    }
}

Write-Host ''
Write-Host '=== GEMINI: FRONTEND vs LANDING ===' -ForegroundColor Cyan
$laGem = Join-Path $landing 'gemini'
$gemIdenticalLa = @()
$gemDifferentLa = @()
foreach ($f in $feGemFiles) {
    $laFile = Join-Path $laGem $f.Name
    if (Test-Path $laFile) {
        $feHash = (Get-FileHash $f.FullName -Algorithm MD5).Hash
        $laHash = (Get-FileHash $laFile -Algorithm MD5).Hash
        if ($feHash -eq $laHash) {
            Write-Host ('  IDENTICAL: ' + $f.Name) -ForegroundColor Green
            $gemIdenticalLa += $f.Name
        } else {
            Write-Host ('  DIFFERENT: ' + $f.Name) -ForegroundColor Yellow
            $gemDifferentLa += $f.Name
        }
    } else {
        Write-Host ('  LANDING MISSING: ' + $f.Name) -ForegroundColor Gray
    }
}

# === SUMMARY ===
Write-Host ''
Write-Host '=============================' -ForegroundColor White
Write-Host '        SUMMARY              ' -ForegroundColor White
Write-Host '=============================' -ForegroundColor White
Write-Host ('Top-level identical studio: ' + $studioIdentical.Count + ' files')
Write-Host ('Top-level different studio: ' + $studioDifferent.Count + ' files')
Write-Host ('Top-level identical landing: ' + $landingIdentical.Count + ' files')
Write-Host ('Top-level different landing: ' + $landingDifferent.Count + ' files')
Write-Host ('Admin identical studio: ' + $adminIdenticalSt.Count + ' files')
Write-Host ('Admin different studio: ' + $adminDifferentSt.Count + ' files')
Write-Host ('Admin identical landing: ' + $adminIdenticalLa.Count + ' files')
Write-Host ('Admin different landing: ' + $adminDifferentLa.Count + ' files')
Write-Host ('Gemini identical studio: ' + $gemIdenticalSt.Count + ' files')
Write-Host ('Gemini different studio: ' + $gemDifferentSt.Count + ' files')
Write-Host ('Gemini identical landing: ' + $gemIdenticalLa.Count + ' files')
Write-Host ('Gemini different landing: ' + $gemDifferentLa.Count + ' files')
Write-Host ''
Write-Host ('TOTAL IDENTICAL (can delete): ' + ($studioIdentical.Count + $landingIdentical.Count + $adminIdenticalSt.Count + $adminIdenticalLa.Count + $gemIdenticalSt.Count + $gemIdenticalLa.Count))
Write-Host ('TOTAL DIFFERENT (keep): ' + ($studioDifferent.Count + $landingDifferent.Count + $adminDifferentSt.Count + $adminDifferentLa.Count + $gemDifferentSt.Count + $gemDifferentLa.Count))

if ($studioDifferent.Count -gt 0) {
    Write-Host ''
    Write-Host 'Different studio files:' -ForegroundColor Yellow
    $studioDifferent | ForEach-Object { Write-Host ('  ' + $_) }
}
if ($landingDifferent.Count -gt 0) {
    Write-Host ''
    Write-Host 'Different landing files:' -ForegroundColor Yellow
    $landingDifferent | ForEach-Object { Write-Host ('  ' + $_) }
}
if ($adminDifferentSt.Count -gt 0) {
    Write-Host ''
    Write-Host 'Different admin studio files:' -ForegroundColor Yellow
    $adminDifferentSt | ForEach-Object { Write-Host ('  ' + $_) }
}
if ($adminDifferentLa.Count -gt 0) {
    Write-Host ''
    Write-Host 'Different admin landing files:' -ForegroundColor Yellow
    $adminDifferentLa | ForEach-Object { Write-Host ('  ' + $_) }
}
if ($gemDifferentSt.Count -gt 0) {
    Write-Host ''
    Write-Host 'Different gemini studio files:' -ForegroundColor Yellow
    $gemDifferentSt | ForEach-Object { Write-Host ('  ' + $_) }
}
if ($gemDifferentLa.Count -gt 0) {
    Write-Host ''
    Write-Host 'Different gemini landing files:' -ForegroundColor Yellow
    $gemDifferentLa | ForEach-Object { Write-Host ('  ' + $_) }
}
