param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]] $PaperclipArguments
)

$ErrorActionPreference = 'Stop'
$paperclipProjectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$paperclipRepoRoot = Split-Path $paperclipProjectRoot
$paperclipLocalRoot = Join-Path (Split-Path $paperclipRepoRoot) 'claude-storage-local/paperclip'
$paperclipNodeRoot = Join-Path $paperclipLocalRoot 'runtime/node-v24.22.2-win-x64'
$paperclipNode = Join-Path $paperclipNodeRoot 'node.exe'
$paperclipEntry = Join-Path $paperclipLocalRoot 'app/node_modules/paperclipai/dist/index.js'
$paperclipState = Join-Path $paperclipLocalRoot 'state'
if (-not (Test-Path -LiteralPath $paperclipNode) -or -not (Test-Path -LiteralPath $paperclipEntry)) {
    throw 'Chưa có Paperclip hoặc Node riêng. Xem docs/skills/personal-workspace/paperclip.md để cài lại.'
}
if (-not $PaperclipArguments -or $PaperclipArguments.Count -eq 0) {
    $PaperclipArguments = @('--help')
}
# Các lệnh setup luôn trỏ vào instance riêng, trừ khi người gọi chỉ định rõ.
if ($PaperclipArguments[0] -in @('onboard', 'run', 'doctor', 'configure') -and
    $PaperclipArguments.Count -eq 1) {
    $PaperclipArguments += @('--data-dir', $paperclipState)
} elseif ($PaperclipArguments[0] -in @('onboard', 'doctor', 'configure') -or
          ($PaperclipArguments[0] -eq 'run' -and $PaperclipArguments[1].StartsWith('-'))) {
    if (-not ($PaperclipArguments | Where-Object { $_ -eq '--data-dir' -or $_ -eq '-d' -or $_.StartsWith('--data-dir=') })) {
        $PaperclipArguments += @('--data-dir', $paperclipState)
    }
}
$paperclipOldPath = $env:PATH
$paperclipOldNoBrowser = $env:PAPERCLIP_NO_BROWSER
$paperclipOldUpdateCheck = $env:PAPERCLIP_UPDATE_CHECK
$paperclipExitCode = 1
Push-Location -LiteralPath $paperclipLocalRoot
try {
    $env:PATH = $paperclipNodeRoot + ';' + $env:PATH
    $env:PAPERCLIP_NO_BROWSER = '1'
    $env:PAPERCLIP_UPDATE_CHECK = '0'
    & $paperclipNode $paperclipEntry @PaperclipArguments
    $paperclipExitCode = $LASTEXITCODE
} finally {
    $env:PATH = $paperclipOldPath
    $env:PAPERCLIP_NO_BROWSER = $paperclipOldNoBrowser
    $env:PAPERCLIP_UPDATE_CHECK = $paperclipOldUpdateCheck
    Pop-Location
}
exit $paperclipExitCode
