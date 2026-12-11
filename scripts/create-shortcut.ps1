# Creates the desktop shortcut that opens 红旗旗工作台 (runs scripts/open-workbench.vbs).
# Run once per computer, from anywhere:  powershell -ExecutionPolicy Bypass -File scripts\create-shortcut.ps1
# -Folder puts the shortcut somewhere other than the desktop (used for testing).
param(
  [string]$Folder = [Environment]::GetFolderPath('Desktop'),
  [string]$Name = '红旗旗工作台'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$vbs = Join-Path $root 'scripts\open-workbench.vbs'
$ico = Join-Path $root 'scripts\workbench.ico'
if (-not (Test-Path $vbs)) { throw "Cannot find $vbs" }

$lnk = Join-Path $Folder "$Name.lnk"
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
$s.Arguments = "`"$vbs`""
$s.WorkingDirectory = $root
$s.IconLocation = "$ico,0"
$s.Description = '打开红旗旗工作台 HQQ Workbench'
$s.Save()
Write-Output "Shortcut created: $lnk"
