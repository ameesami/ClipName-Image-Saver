# Registers the folder helper with Chrome (current user only, no admin needed).
param([string]$ExtensionId)
$ErrorActionPreference = 'Stop'
$name = 'clipname_image_saver.folder_helper'

if (-not $ExtensionId) {
    Write-Host 'Open chrome://extensions, turn on Developer mode, and copy the ID of "ClipName Image Saver".'
    $ExtensionId = Read-Host 'Extension ID'
}
$ExtensionId = $ExtensionId.Trim()
if ($ExtensionId -notmatch '^[a-p]{32}$') {
    throw "'$ExtensionId' is not an extension ID (32 letters a-p)."
}

$manifestPath = Join-Path $PSScriptRoot "$name.json"
$manifest = [ordered]@{
    name            = $name
    description     = 'Lists file names in a folder for ClipName Image Saver'
    path            = (Join-Path $PSScriptRoot 'host.cmd')
    type            = 'stdio'
    allowed_origins = @("chrome-extension://$ExtensionId/")
}
# UTF-8 without BOM: Chrome refuses a manifest that starts with a BOM
[IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))

$key = "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$name"
New-Item -Path $key -Force | Out-Null
Set-Item -Path $key -Value $manifestPath

Write-Host "Installed. Reload the extension in chrome://extensions."
