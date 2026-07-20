param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("protect", "unprotect")]
  [string]$Mode
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Security

$value = [Console]::In.ReadToEnd()

if ($Mode -eq "protect") {
  $plain = [Text.Encoding]::UTF8.GetBytes($value)
  $cipher = [Security.Cryptography.ProtectedData]::Protect(
    $plain,
    $null,
    [Security.Cryptography.DataProtectionScope]::CurrentUser
  )
  [Console]::Out.Write([Convert]::ToBase64String($cipher))
  exit 0
}

$cipher = [Convert]::FromBase64String($value.Trim())
$plain = [Security.Cryptography.ProtectedData]::Unprotect(
  $cipher,
  $null,
  [Security.Cryptography.DataProtectionScope]::CurrentUser
)
[Console]::Out.Write([Text.Encoding]::UTF8.GetString($plain))
