param(
  [Parameter(Mandatory=$true)][ValidateSet('Connect','Read')][string]$Action,
  [Parameter(Mandatory=$true)][string]$Path,
  [string]$BaseUrl,
  [string]$AuthProfile,
  [switch]$FromStdin
)
$ErrorActionPreference = 'Stop'
$stage = 'input'
try {
  # Node may inherit PowerShell 7's PSModulePath. Load Windows' own modules explicitly.
  Import-Module -Name ([IO.Path]::Combine($PSHOME, 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1')) -ErrorAction Stop
  Import-Module -Name ([IO.Path]::Combine($PSHOME, 'Modules/Microsoft.PowerShell.Utility/Microsoft.PowerShell.Utility.psd1')) -ErrorAction Stop
  Import-Module -Name ([IO.Path]::Combine($PSHOME, 'Modules/Microsoft.PowerShell.Management/Microsoft.PowerShell.Management.psd1')) -ErrorAction Stop
  if ($Action -eq 'Read') {
    $encrypted = [IO.File]::ReadAllText($Path)
    $secure = ConvertTo-SecureString -String $encrypted
    $plain = [Net.NetworkCredential]::new('', $secure).Password
    [Console]::Out.Write($plain)
  } else {
    $uri = [Uri]$BaseUrl
    if (-not $uri.IsLoopback -or $uri.Scheme -ne 'http') { throw 'LOCAL_URL_REQUIRED' }
    if ($FromStdin) {
      $secure = ConvertTo-SecureString -String ([Console]::In.ReadToEnd().Trim()) -AsPlainText -Force
    } else {
      $secure = Read-Host 'Paste Tasks session cookie (hidden)' -AsSecureString
    }
    $plain = [Net.NetworkCredential]::new('', $secure).Password
    if ($plain.Trim().Length -lt 8 -or $plain -match '[\r\n]') { throw 'INVALID_CREDENTIAL' }
    $stage = 'storage'
    $directory = [IO.Path]::GetDirectoryName($Path)
    [IO.Directory]::CreateDirectory($directory) | Out-Null
    $temporary = $Path + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
    try {
      [IO.File]::WriteAllText($temporary, (ConvertFrom-SecureString -SecureString $secure))
      Move-Item -LiteralPath $temporary -Destination $Path -Force
    } finally {
      if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
    }
    # Node validates the API using this encrypted temporary file before activating it.
    Write-Output 'Checking Tasks connection...'
  }
} catch {
  $commandHint = ''
  if ($_.Exception -is [Management.Automation.CommandNotFoundException] -and $_.Exception.CommandName -match '^[A-Za-z-]{1,60}$') { $commandHint = '; command=' + $_.Exception.CommandName }
  [Console]::Error.WriteLine('TASKS_CREDENTIAL_OPERATION_FAILED: stage=' + $stage + '; type=' + $_.Exception.GetType().Name + $commandHint + '. Check session cookie and Tasks server.')
  exit 1
} finally {
  $plain = $null
  if ($secure) { $secure.Dispose() }
}
