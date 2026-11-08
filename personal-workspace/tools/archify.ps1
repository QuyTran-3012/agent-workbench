param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]] $ArchifyArguments
)

$ErrorActionPreference = 'Stop'
$archifyProjectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$archifyEntry = Join-Path $archifyProjectRoot '.claude/skills/archify/bin/archify.mjs'
if (-not $ArchifyArguments -or $ArchifyArguments.Count -eq 0) {
    $ArchifyArguments = @('doctor')
}
$archifyExitCode = 1
Push-Location -LiteralPath $archifyProjectRoot
try {
    & node $archifyEntry @ArchifyArguments
    $archifyExitCode = $LASTEXITCODE
} finally {
    Pop-Location
}
exit $archifyExitCode
