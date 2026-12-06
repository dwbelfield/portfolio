# Has Word export each document in a jobs file to PDF. Called by scripts/update-resumes.py.
#
#   powershell -File scripts/export-resume-pdfs.ps1 -Jobs jobs.json
#
# The jobs file is a JSON list of { "docx": path, "pdf": path }. For each PDF written it prints
# a line "OK<tab>pdf path<tab>pages".
#
# Word driven in the background sometimes stalls on a prompt nobody can see. So every document
# gets its own Word session with a time limit; a stalled one is ended and tried again on a fresh
# copy under a new name, which keeps Word's crash recovery from recognising the file.
param([Parameter(Mandatory = $true)][string]$Jobs)

$ErrorActionPreference = 'Stop'
$limit = 45
$tries = 4

function Stop-AutomationWord {
  Get-CimInstance Win32_Process -Filter "Name='WINWORD.EXE'" |
    Where-Object { $_.CommandLine -match '/Automation' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -Confirm:$false -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2
}

$work = Join-Path ([System.IO.Path]::GetTempPath()) ("resume-export-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $work | Out-Null
try {
  foreach ($item in (Get-Content -Raw -Encoding UTF8 $Jobs | ConvertFrom-Json)) {
    $done = $false
    for ($try = 1; $try -le $tries -and -not $done; $try++) {
      $copy = Join-Path $work ("t$try-" + [System.IO.Path]::GetFileName($item.docx))
      $out = Join-Path $work ("t$try-" + [System.IO.Path]::GetFileName($item.pdf))
      Copy-Item $item.docx $copy
      $job = Start-Job -ArgumentList $copy, $out -ScriptBlock {
        param($copy, $out)
        $word = New-Object -ComObject Word.Application
        $word.Visible = $false
        $word.DisplayAlerts = 0
        $doc = $word.Documents.Open($copy, $false, $true, $false)
        $doc.SaveAs2($out, 17)
        $doc.ComputeStatistics(2)
        $doc.Close(0)
        $word.Quit()
      }
      Wait-Job $job -Timeout $limit | Out-Null
      $pages = Receive-Job $job -ErrorAction SilentlyContinue | Select-Object -Last 1
      if ($job.State -eq 'Completed' -and (Test-Path $out)) {
        Copy-Item $out $item.pdf -Force
        Write-Output ("OK`t" + $item.pdf + "`t" + $pages)
        $done = $true
      } else {
        Stop-Job $job -ErrorAction SilentlyContinue
        Stop-AutomationWord
      }
      Remove-Job $job -Force -ErrorAction SilentlyContinue
    }
    if (-not $done) { Write-Output ("FAILED`t" + $item.pdf) }
  }
} finally {
  Stop-AutomationWord
  Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
