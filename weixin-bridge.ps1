$ErrorActionPreference = "Stop"

$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if ($nodeCommand) {
  $node = $nodeCommand.Source
} else {
  $node = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
}

if (-not (Test-Path -LiteralPath $node)) {
  Write-Error "Node.js 22+ was not found. Install Node.js or run this project inside Codex Desktop."
  exit 1
}

$cli = Join-Path $PSScriptRoot "dist\cli.js"
if (-not (Test-Path -LiteralPath $cli)) {
  Write-Error "The bridge is not built. Run pnpm build first."
  exit 1
}

& $node $cli @args
exit $LASTEXITCODE
