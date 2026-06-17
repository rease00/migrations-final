# Compare component files across frontend, studio, and landing
$base = "C:\Users\rease\Desktop\vflowai"
$dirs = @(
    "$base\frontend\src\components",
    "$base\apps\studio\src\components",
    "$base\apps\landing\src\components"
)
$uiDirs = @(
    "$base\frontend\src\ui",
    "$base\apps\studio\src\ui",
    "$base\apps\landing\src\ui"
)

function Hash-Dir($dirList, $label) {
    $results = @{}
    foreach ($dir in $dirList) {
        if (!(Test-Path $dir)) { continue }
        Get-ChildItem -Path $dir -Recurse -File | ForEach-Object {
            $hash = (Get-FileHash $_.FullName -Algorithm MD5).Hash
            $rel = $_.FullName.Replace($dir + "\", "")
            $key = "$label/$rel"
            if (!$results.ContainsKey($key)) { $results[$key] = @{} }
            $results[$key][$dir] = $hash
        }
    }
    return $results
}

Write-Output "=== COMPONENT FILE COMPARISON ==="
Write-Output ""

# Compare components directory
$allFiles = @{}
foreach ($dir in $dirs) {
    if (!(Test-Path $dir)) { continue }
    Get-ChildItem -Path $dir -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Replace($dir + "\", "")
        $hash = (Get-FileHash $_.FullName -Algorithm MD5).Hash
        $shortDir = $dir.Replace($base + "\", "")
        if (!$allFiles.ContainsKey($rel)) { $allFiles[$rel] = @{} }
        $allFiles[$rel][$shortDir] = $hash
    }
}

Write-Output "--- components/ files ---"
foreach ($file in ($allFiles.Keys | Sort-Object)) {
    $locations = $allFiles[$file]
    if ($locations.Count -gt 1) {
        $uniqueHashes = $locations.Values | Sort-Object -Unique
        $status = if ($uniqueHashes.Count -eq 1) { "IDENTICAL" } else { "DIFFERENT" }
        Write-Output "${file}: ${status} (in $($locations.Count) locations)"
        foreach ($loc in ($locations.Keys | Sort-Object)) {
            Write-Output "  $loc => $($locations[$loc])"
        }
    }
}

# Now compare ui directory
$allUiFiles = @{}
foreach ($dir in $uiDirs) {
    if (!(Test-Path $dir)) { continue }
    Get-ChildItem -Path $dir -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Replace($dir + "\", "")
        $hash = (Get-FileHash $_.FullName -Algorithm MD5).Hash
        $shortDir = $dir.Replace($base + "\", "")
        if (!$allUiFiles.ContainsKey($rel)) { $allUiFiles[$rel] = @{} }
        $allUiFiles[$rel][$shortDir] = $hash
    }
}

Write-Output ""
Write-Output "--- ui/ files ---"
foreach ($file in ($allUiFiles.Keys | Sort-Object)) {
    $locations = $allUiFiles[$file]
    if ($locations.Count -gt 1) {
        $uniqueHashes = $locations.Values | Sort-Object -Unique
        $status = if ($uniqueHashes.Count -eq 1) { "IDENTICAL" } else { "DIFFERENT" }
        Write-Output "${file}: ${status} (in $($locations.Count) locations)"
        foreach ($loc in ($locations.Keys | Sort-Object)) {
            Write-Output "  $loc => $($locations[$loc])"
        }
    }
}

Write-Output ""
Write-Output "=== SUMMARY ==="
$identicalCount = 0
$diffCount = 0
foreach ($file in ($allFiles.Keys | Sort-Object)) {
    $locations = $allFiles[$file]
    if ($locations.Count -gt 1) {
        $uniqueHashes = $locations.Values | Sort-Object -Unique
        if ($uniqueHashes.Count -eq 1) { $identicalCount++ } else { $diffCount++ }
    }
}
foreach ($file in ($allUiFiles.Keys | Sort-Object)) {
    $locations = $allUiFiles[$file]
    if ($locations.Count -gt 1) {
        $uniqueHashes = $locations.Values | Sort-Object -Unique
        if ($uniqueHashes.Count -eq 1) { $identicalCount++ } else { $diffCount++ }
    }
}
Write-Output "Identical duplicates: $identicalCount"
Write-Output "Different duplicates: $diffCount"
Write-Output "Total duplicated files: $($identicalCount + $diffCount)"
