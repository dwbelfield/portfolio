# Runs the refresh (see docs/keeping-current.md) and puts whatever changed into a pull request.
# It never merges and never touches master: the live site changes only when the pull request is approved.
#
#   powershell -File scripts/weekly-refresh.ps1             run it now
#   powershell -File scripts/weekly-refresh.ps1 -NoPush     run it, say what changed, push nothing
#   powershell -File scripts/weekly-refresh.ps1 -Install    add the weekly task to Windows (Mondays at 9:00)
#   powershell -File scripts/weekly-refresh.ps1 -Uninstall  take the task out again
#
# What a run does:
#   1. makes a spare working copy of master outside this folder, so whatever is open here is left alone;
#   2. measures the figures and updates the resumes there (the Word originals stay in docs/resume/ of this folder);
#   3. if any file changed, commits it to the branch refresh/figures, pushes that branch and opens a pull request,
#      or updates the one already open. If nothing changed it stops, and there is nothing to approve.
#
# It needs what `npm run refresh` needs: git, node, python, Word, and the GitHub CLI signed in.
# Each run is written to %USERPROFILE%\.portfolio-refresh\refresh.log.
param(
  [switch]$Install,
  [switch]$Uninstall,
  [switch]$NoPush,
  # The branch a run starts from. Only for trying a change to these scripts before it is merged.
  [string]$Base = 'origin/master'
)

$ErrorActionPreference = 'Stop'
$task = 'Portfolio weekly refresh'
$repo = Split-Path $PSScriptRoot -Parent
$branch = 'refresh/figures'
# Not under AppData: Python from the Microsoft Store cannot see folders other programs make there.
$state = Join-Path $env:USERPROFILE '.portfolio-refresh'
$tree = Join-Path $state 'worktree'
$log = Join-Path $state 'refresh.log'

if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $task -Confirm:$false
  Write-Output "Removed the task '$task'."
  return
}

if ($Install) {
  $run = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}"' -f $PSCommandPath
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $run -WorkingDirectory $repo
  $trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At 9am
  # If the machine was off on Monday morning, run when it is next on. Word needs the desktop, so the
  # task runs only while this account is signed in, which is what registering it without a password gives.
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 1)
  Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Settings $settings -Force `
    -Description 'Measures the portfolio figures, updates the resumes, and opens a pull request if anything changed. Merges nothing.' | Out-Null
  Write-Output "Added the task '$task': Mondays at 9:00. Its log is $log."
  return
}

New-Item -ItemType Directory -Force $state | Out-Null
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$env:PYTHONIOENCODING = 'utf-8'

function Write-Log([string]$line) {
  $stamped = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $line
  Add-Content -Path $log -Value $stamped -Encoding UTF8
  Write-Host $stamped
}

# Runs one command, writes what it printed to the log, and stops the run if it failed.
function Invoke-Step([string]$what, [scriptblock]$command) {
  Write-Log $what
  $ErrorActionPreference = 'Continue'
  $printed = @(& $command 2>&1 | ForEach-Object { "$_" })
  $code = $LASTEXITCODE
  foreach ($line in $printed) { if ($line.Trim()) { Write-Log "    $line" } }
  if ($code -ne 0) { throw "$what failed (exit code $code)." }
  return , $printed
}

function Remove-Tree {
  if (-not (Test-Path $tree)) { return }
  # git reports on stderr, which would stop the run here if errors were still set to stop it.
  $ErrorActionPreference = 'Continue'
  & git -C $repo worktree remove --force $tree 2>$null | Out-Null
  if (Test-Path $tree) { Remove-Item $tree -Recurse -Force -Confirm:$false }
  & git -C $repo worktree prune 2>$null | Out-Null
}

$failed = $false
try {
  Write-Log "Run started from $repo ($Base)."
  Set-Location $repo
  Invoke-Step 'Fetch from GitHub' { git fetch --quiet origin } | Out-Null
  Remove-Tree
  Invoke-Step 'Make a spare working copy' { git worktree add --quiet --detach $tree $Base } | Out-Null
  Set-Location $tree

  $env:RESUME_ORIGINALS = Join-Path $repo 'docs\resume'
  $figures = Invoke-Step 'Measure the figures' { node scripts/refresh-facts.mjs }
  $resumes = Invoke-Step 'Update the resumes' { python scripts/update-resumes.py }

  $changed = @(& git status --porcelain)
  if (-not $changed) {
    Write-Log 'Nothing has changed. No pull request.'
    return
  }
  foreach ($line in $changed) { Write-Log "    $line" }
  if ($NoPush) {
    Write-Log 'Those files changed. Nothing pushed (-NoPush).'
    return
  }

  $day = Get-Date -Format 'yyyy-MM-dd'
  Invoke-Step 'Commit' { git add -A; git commit --quiet -m "Refresh the figures, $day" } | Out-Null
  Invoke-Step "Push $branch" { git push --quiet --force origin "HEAD:refs/heads/$branch" } | Out-Null

  $body = @(
    "The weekly refresh found something to update. Nothing is live until this is merged."
    ''
    '**Figures** (`src/content/facts.json`)'
    ''
    '```'
    $figures
    '```'
    ''
    '**Resumes**'
    ''
    '```'
    ($resumes | Where-Object { $_.Trim() })
    '```'
    ''
    'Opened by `scripts/weekly-refresh.ps1`. See `docs/keeping-current.md`.'
  ) -join "`n"
  $bodyFile = Join-Path $state 'pull-request.md'
  [System.IO.File]::WriteAllText($bodyFile, $body, (New-Object System.Text.UTF8Encoding $false))

  $open = (Invoke-Step 'Look for an open pull request' { gh pr list --head $branch --state open --json number --jq '.[0].number' }) -join ''
  if ($open.Trim()) {
    Invoke-Step "Update pull request $($open.Trim())" { gh pr edit $open.Trim() --title "Refresh the figures, $day" --body-file $bodyFile } | Out-Null
  } else {
    Invoke-Step 'Open a pull request' { gh pr create --base master --head $branch --title "Refresh the figures, $day" --body-file $bodyFile } | Out-Null
  }
} catch {
  $failed = $true
  Write-Log "FAILED: $($_.Exception.Message)"
} finally {
  Set-Location $repo
  Remove-Tree
  Write-Log 'Run finished.'
}
if ($failed) { exit 1 }
