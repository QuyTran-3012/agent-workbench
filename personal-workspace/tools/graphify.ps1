param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]] $GraphifyArguments
)

$ErrorActionPreference = 'Stop'
$graphifyProjectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$graphifyPython = Join-Path $graphifyProjectRoot '.tools/graphify/.venv/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $graphifyPython)) {
    throw "Chua co moi truong Graphify rieng. Xem docs/skills/personal-workspace/graphify.md de cai dat."
}
if (-not $GraphifyArguments -or $GraphifyArguments.Count -eq 0) {
    $GraphifyArguments = @('--help')
}
$graphifyExitCode = 1
Push-Location -LiteralPath $graphifyProjectRoot
try {
    & $graphifyPython -m graphify @GraphifyArguments
    $graphifyExitCode = $LASTEXITCODE
} finally {
    Pop-Location
}
exit $graphifyExitCode
