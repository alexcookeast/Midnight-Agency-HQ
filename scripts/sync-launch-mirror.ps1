<#
  One-way sync: Midnight-Agency-HQ -> the public launch mirror (Uncle Alex's Pizza Parlour).
  Copies only the runtime files, only as committed on the chosen ref (never your working folder), commits them in the
  mirror and leaves the push to you unless you add -Push. Nothing in this repository is changed.

  Usage (from anywhere):  powershell -ExecutionPolicy Bypass -File scripts\sync-launch-mirror.ps1 [-Target C:\src\unclealexpizza.github.io] [-Ref origin/main] [-Push]
#>
param(
  [string]$Target = 'C:\src\unclealexpizza.github.io',
  [string]$Ref = 'origin/main',
  [string]$Remote = 'https://github.com/UncleAlexPizza/unclealexpizza.github.io.git',
  [switch]$Push
)
$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $PSScriptRoot
$include = 'index.html', 'midnight-agency-passcode.html', 'player-dashboard.html', 'sw.js', 'sw-manifest.json', 'assets', 'css', 'data', 'js'

function Invoke-Git([string]$Dir) {
  $rest = $args
  & git -C $Dir @rest
  if ($LASTEXITCODE -ne 0) { throw "git $($rest -join ' ') failed in $Dir" }
}

Invoke-Git $source fetch --quiet origin
$sha = (Invoke-Git $source rev-parse "$Ref^{commit}").Trim()

# The mirror folder: create it on main, or check that it really is the mirror before touching anything.
if (-not (Test-Path (Join-Path $Target '.git'))) {
  if ((Test-Path $Target) -and (Get-ChildItem -Force $Target)) { throw "$Target exists, is not empty and is not a git repository." }
  New-Item -ItemType Directory -Force $Target | Out-Null
  Invoke-Git $Target init --quiet
  Invoke-Git $Target symbolic-ref HEAD refs/heads/main
  Invoke-Git $Target remote add origin $Remote
}
$origin = (Invoke-Git $Target remote get-url origin).Trim()
if ($origin -ne $Remote) { throw "$Target points at $origin, not $Remote. Nothing was changed." }
if ((Invoke-Git $Target symbolic-ref --short HEAD).Trim() -ne 'main') { throw "$Target is not on branch main." }
if (Invoke-Git $Target status --porcelain) { throw "$Target has uncommitted changes. Commit or discard them first." }
if (Invoke-Git $Target ls-remote --heads origin main) { Invoke-Git $Target pull --quiet --ff-only origin main }

$work = Join-Path ([IO.Path]::GetTempPath()) ("launch-mirror-" + [guid]::NewGuid())
$zip = "$work.zip"
try {
  Invoke-Git $source archive --format=zip "--output=$zip" $sha '--' @include
  Expand-Archive -Path $zip -DestinationPath $work
  Get-ChildItem -Recurse -Force -File $work -Include 'desktop.ini', '*.ps1', '*.patch' | Remove-Item -Force

  # The source's offline list also names the grown-ups' GM Suite, which is not mirrored: trim the list to what is here,
  # before the mirror folder is touched.
  $manifestPath = Join-Path $work 'sw-manifest.json'
  $manifest = Get-Content -Raw -Encoding UTF8 $manifestPath | ConvertFrom-Json
  $kept = @($manifest.files | Where-Object { $_ -notmatch '^(\./)?gm-suite/' })
  $bytes = [long]0
  $missing = @()
  foreach ($f in $kept) {
    if ($f -eq './') { continue }
    $p = Join-Path $work ([uri]::UnescapeDataString($f) -replace '^\./', '')
    if (Test-Path -LiteralPath $p -PathType Leaf) { $bytes += (Get-Item -LiteralPath $p).Length } else { $missing += $f }
  }
  if ($missing.Count) { throw "sw-manifest.json lists missing files: $($missing[0..4] -join ', ')" }
  $manifest.files = $kept
  $manifest.count = $kept.Count
  $manifest.bytes = $bytes
  $manifest.version = "$($manifest.version)-mirror"
  [IO.File]::WriteAllText($manifestPath, (ConvertTo-Json $manifest -Compress -Depth 4), (New-Object Text.UTF8Encoding($false)))

  # Replace the mirror's contents (so files removed upstream disappear here too), keeping .git.
  Get-ChildItem -Force $Target | Where-Object { $_.Name -ne '.git' } | Remove-Item -Recurse -Force
  Get-ChildItem -Force $work | Copy-Item -Destination $Target -Recurse -Force
}
finally {
  if (Test-Path $work) { Remove-Item -Recurse -Force $work }
  if (Test-Path $zip) { Remove-Item -Force $zip }
}

$utf8 = New-Object Text.UTF8Encoding($false)
$readme = @"
# Uncle Alex's Pizza Parlour

Launch build, synced from Midnight-Agency-HQ. Do not edit here: change the source project and sync again.

Pinned source commit: $sha
"@
[IO.File]::WriteAllText((Join-Path $Target 'README.md'), ($readme -replace "`r`n", "`n") + "`n", $utf8)
[IO.File]::WriteAllText((Join-Path $Target '.nojekyll'), '', $utf8)
[IO.File]::WriteAllText((Join-Path $Target '.gitattributes'), "* -text`n", $utf8)

Invoke-Git $Target add --all
if (Invoke-Git $Target status --porcelain) {
  Invoke-Git $Target commit --quiet -m "Sync from Midnight-Agency-HQ $($sha.Substring(0, 7))"
  Write-Host "Committed a sync of $sha"
} else {
  Write-Host "Already up to date with $sha"
}
$files = @(Invoke-Git $Target ls-files)
Write-Host ("Mirrored files: {0}. Offline download: {1:N0} bytes." -f $files.Count, $bytes)
if ($Push) { Invoke-Git $Target push -u origin main } else { Write-Host "To publish:  git -C `"$Target`" push -u origin main" }
