# Axon Self-Hosted Multi-OS Native Toolchain Installer (Windows x64)
# Usage:
#   Local checkout : .\install.ps1
#   One-liner      : irm https://raw.githubusercontent.com/Khangdz82/Axon/master/install.ps1 | iex
#   Uninstall      : .\install.ps1 -Uninstall
param(
    [switch]$Uninstall,
    [switch]$Local,
    [string]$Version = "1.2.2",
    [string]$Repo = "Khangdz82/Axon"
)
$ErrorActionPreference = "Stop"

if ($Version -notmatch '^[0-9]+\.[0-9]+\.[0-9]+([-.][A-Za-z0-9]+)?$') {
    throw "Invalid Version format: $Version"
}
if ($Repo -notmatch '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' -or $Repo.Contains('..')) {
    throw "Invalid Repo format: $Repo"
}

$AxonRoot = if ($env:AXON_HOME) { $env:AXON_HOME } else { Join-Path $env:USERPROFILE ".axon" }
$InstallBin = Join-Path $AxonRoot "bin"
$InstallStd = Join-Path $AxonRoot "std"
$AxcExe = Join-Path $InstallBin "axc.exe"

if ($Uninstall) {
    $ResolvedRoot = [System.IO.Path]::GetFullPath($AxonRoot).TrimEnd('\', '/')
    $ResolvedHome = [System.IO.Path]::GetFullPath($env:USERPROFILE).TrimEnd('\', '/')
    if ([string]::IsNullOrWhiteSpace($ResolvedRoot) -or $ResolvedRoot.Length -le 3 -or $ResolvedRoot -ieq $ResolvedHome) {
        throw "Refusing to remove unsafe AXON_HOME path: $AxonRoot"
    }
    if (Test-Path -LiteralPath $AxonRoot) { Remove-Item -LiteralPath $AxonRoot -Recurse -Force }
    $UserPath = [Environment]::GetEnvironmentVariable("Path", [EnvironmentVariableTarget]::User)
    if ($UserPath) {
        $Norm = $InstallBin.TrimEnd('\').ToLowerInvariant()
        $Kept = @($UserPath -split ';' | Where-Object { $_.Trim().Length -gt 0 -and $_.Trim().TrimEnd('\').ToLowerInvariant() -ne $Norm })
        [Environment]::SetEnvironmentVariable("Path", ($Kept -join ';'), [EnvironmentVariableTarget]::User)
    }
    Write-Host "[+] Uninstalled Axon from $AxonRoot" -ForegroundColor Green
    exit 0
}

Write-Host "[*] Installing Axon v$Version (win-x64) Self-Hosted Native Toolchain..." -ForegroundColor Cyan

New-Item -ItemType Directory -Path $InstallBin -Force | Out-Null
New-Item -ItemType Directory -Path $InstallStd -Force | Out-Null

# Require explicit `-Local` to install from local checkout/CWD (prevents CWD binary hijack on `irm ... | iex` — CWE-426)
$LocalRoot = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$CurrentAxc = Join-Path $LocalRoot "bin\axc.exe"
$LocalStd = Join-Path $LocalRoot "std"
$ZipPkg = Join-Path $LocalRoot "dist\axon-v$Version-win-x64.zip"

if ($Local -and (Test-Path -LiteralPath $CurrentAxc) -and (Test-Path -LiteralPath $LocalStd)) {
    Copy-Item -LiteralPath $CurrentAxc -Destination $AxcExe -Force
    $CurrentJit = Join-Path $LocalRoot "bin\axc_jit.dll"
    if (Test-Path -LiteralPath $CurrentJit) {
        Copy-Item -LiteralPath $CurrentJit -Destination (Join-Path $InstallBin "axc_jit.dll") -Force
    }
    if (Test-Path -LiteralPath $InstallStd) { Remove-Item -LiteralPath $InstallStd -Recurse -Force }
    New-Item -ItemType Directory -Path $InstallStd -Force | Out-Null
    Copy-Item -Path (Join-Path $LocalStd "*") -Destination $InstallStd -Recurse -Force
    foreach ($extra in @("AXON_LLM_SPEC.md", "axon_mcp.json")) {
        $p = Join-Path $LocalRoot $extra
        if (Test-Path -LiteralPath $p) { Copy-Item -LiteralPath $p -Destination $AxonRoot -Force }
    }
} elseif ($Local -and (Test-Path -LiteralPath $ZipPkg)) {
    Write-Host "[*] Extracting local package ($ZipPkg)..." -ForegroundColor Cyan
    Expand-Archive -LiteralPath $ZipPkg -DestinationPath $AxonRoot -Force
} elseif ($Local) {
    throw "-Local specified but neither bin\axc.exe + std\ nor $ZipPkg found in $LocalRoot"
} else {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $ArchiveName = "axon-v$Version-win-x64.zip"
    $BaseUrl = "https://github.com/$Repo/releases/download/v$Version"
    $ArchiveUrl = "$BaseUrl/$ArchiveName"
    $SumsUrl = "$BaseUrl/SHA256SUMS.txt"

    $TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("axon-install-" + [Guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $TmpDir -Force | Out-Null
    try {
        $TmpZip = Join-Path $TmpDir $ArchiveName
        $TmpSums = Join-Path $TmpDir "SHA256SUMS.txt"
        Write-Host "[*] Downloading $ArchiveUrl..." -ForegroundColor Cyan
        Invoke-WebRequest -Uri $ArchiveUrl -OutFile $TmpZip -UseBasicParsing
        Invoke-WebRequest -Uri $SumsUrl -OutFile $TmpSums -UseBasicParsing

        $ExpectedLine = Get-Content -LiteralPath $TmpSums | Where-Object { $_ -match ("\s+\*?" + [regex]::Escape($ArchiveName) + "$") } | Select-Object -First 1
        if (-not $ExpectedLine) {
            throw "Checksum entry for $ArchiveName missing from SHA256SUMS.txt"
        }
        $ExpectedSha = ($ExpectedLine.Trim() -split '\s+')[0].ToLowerInvariant()
        $ActualSha = (Get-FileHash -LiteralPath $TmpZip -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($ActualSha -ne $ExpectedSha) {
            throw "SHA-256 mismatch for $ArchiveName! Expected $ExpectedSha, got $ActualSha"
        }
        Write-Host "[+] SHA-256 verified ($ActualSha)" -ForegroundColor Green
        Expand-Archive -LiteralPath $TmpZip -DestinationPath $AxonRoot -Force
    } finally {
        Remove-Item -LiteralPath $TmpDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

$UserPath = [Environment]::GetEnvironmentVariable("Path", [EnvironmentVariableTarget]::User)
if ($null -eq $UserPath) { $UserPath = "" }
$NormalizedBin = $InstallBin.TrimEnd('\').ToLowerInvariant()
$PathEntries = @($UserPath -split ';' | Where-Object { $_.Trim().Length -gt 0 })
$AlreadyInPath = ($PathEntries | Where-Object { $_.Trim().TrimEnd('\').ToLowerInvariant() -eq $NormalizedBin }).Count -gt 0
if (-not $AlreadyInPath) {
    $NewPath = if ($PathEntries.Count -gt 0) { "$InstallBin;$UserPath" } else { $InstallBin }
    [Environment]::SetEnvironmentVariable("Path", $NewPath, [EnvironmentVariableTarget]::User)
    $env:Path = "$InstallBin;$env:Path"
    Write-Host "[+] Added $InstallBin to User PATH." -ForegroundColor Green
}

$TotalBytes = (Get-ChildItem -Path $AxonRoot -Recurse -File | Measure-Object -Property Length -Sum).Sum
$TotalKB = [math]::Round($TotalBytes / 1KB, 1)
Write-Host "[+] Installed Axon v$Version ($TotalKB KB: 11-target compiler + linker + axpm + LSP + MCP + stdlib) to $AxonRoot" -ForegroundColor Green
& $AxcExe version
