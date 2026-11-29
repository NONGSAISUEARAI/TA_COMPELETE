$ErrorActionPreference = 'Stop'
$taskExcel = $null
$taskBook = $null
$taskExitCode = 1
$taskRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
try {
    $taskExcel = New-Object -ComObject Excel.Application
    $taskExcel.Visible = $false
    $taskExcel.DisplayAlerts = $false
    $taskExcel.EnableEvents = $false
    $taskBook = $taskExcel.Workbooks.Add()
    $taskBook.VBProject.VBComponents.Import((Join-Path $taskRoot 'A_FUNC_ASSEMBLY.bas')) | Out-Null
    $taskBook.VBProject.VBComponents.Import((Join-Path $PSScriptRoot 'Test_ASSEMBLY.bas')) | Out-Null
    $taskResult = [string]$taskExcel.Run("'$($taskBook.Name)'!RunAssemblyTests")
    [PSCustomObject]@{ ExcelVersion=$taskExcel.Version; Result=$taskResult } | ConvertTo-Json
    if ($taskResult.StartsWith('PASS:')) { $taskExitCode = 0 }
}
finally {
    if ($null -ne $taskBook) { $taskBook.Close($false) | Out-Null }
    if ($null -ne $taskExcel) { $taskExcel.Quit() }
    foreach ($taskObject in @($taskBook, $taskExcel)) {
        if ($null -ne $taskObject) { [System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($taskObject) | Out-Null }
    }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
}
exit $taskExitCode
