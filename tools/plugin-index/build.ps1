# Build or validate the repository catalog with the installed DSH parser.
[CmdletBinding()]
param([switch]$Check, [switch]$GitOnly)
$ErrorActionPreference = 'Stop'
if ($Check -and $GitOnly) { throw 'Choose either -Check or -GitOnly.' }

$exe = $env:DSH_NODE_EXECUTABLE
if (!$exe) {
  $exe = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\DeepSeek Harness\DeepSeek Harness.exe'
}
if (!(Test-Path -LiteralPath $exe -PathType Leaf)) {
  throw 'Set DSH_NODE_EXECUTABLE to the DSH desktop executable.'
}

$start = [System.Diagnostics.ProcessStartInfo]::new($exe)
$start.UseShellExecute = $false
$start.CreateNoWindow = $true
$start.Environment['ELECTRON_RUN_AS_NODE'] = '1'
if (!$env:DSH_INSTALL_DIR) {
  $start.Environment['DSH_INSTALL_DIR'] = Join-Path (Split-Path $exe) 'resources\app.asar\dsh\node_modules\@deepseek-ai\dsh'
}
$start.ArgumentList.Add((Join-Path $PSScriptRoot 'build-index.mjs'))
if ($Check) { $start.ArgumentList.Add('--check') }
if ($GitOnly) { $start.ArgumentList.Add('--git-only') }
$child = [System.Diagnostics.Process]::Start($start)
try {
  $child.WaitForExit()
  if ($child.ExitCode -ne 0) { throw "Catalog command failed ($($child.ExitCode))" }
} finally {
  $child.Dispose()
}
