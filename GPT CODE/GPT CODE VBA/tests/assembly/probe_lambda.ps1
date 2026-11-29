$ErrorActionPreference = 'Stop'
$taskExcel = $null
$taskBook = $null
try {
    $taskExcel = New-Object -ComObject Excel.Application
    $taskExcel.Visible = $false
    $taskExcel.DisplayAlerts = $false
    $taskExcel.EnableEvents = $false
    $taskBook = $taskExcel.Workbooks.Add()
    $taskModule = $taskBook.VBProject.VBComponents.Add(1)
    $taskModule.CodeModule.AddFromString(@'
Public Function ProbeLambda(ByVal value As Variant) As String
    On Error GoTo Failed
    ProbeLambda = TypeName(value) & ": " & CStr(value)
    Exit Function
Failed:
    ProbeLambda = "VBA error " & Err.Number & " " & Err.Description
End Function
Public Function ProbeLambdaEval(ByVal value As String) As Variant
    ProbeLambdaEval = Application.Caller.Worksheet.Evaluate("LAMBDA(x,--TEXTBEFORE(TEXTAFTER(x,""x""),""mm.""))(""" & Replace(value,"""","""""") & """)")
End Function
'@)
    $taskSheet = $taskBook.Worksheets.Item(1)
    $taskSheet.Range('A1').Value2 = 'P200x936mm. / C'
    $taskSheet.Range('B1').Formula2 = '=ProbeLambda(LAMBDA(x,--TEXTBEFORE(TEXTAFTER(x,"x"),"mm.")))'
    $taskSheet.Range('B2').Formula2 = '=ProbeLambdaEval(A1)'
    $taskSheet.Range('B3').Formula2 = '=LAMBDA(x,--TEXTBEFORE(TEXTAFTER(x,"x"),"mm."))(A1)'
    $taskBook.Names.Add('ProbeOptional','=LAMBDA(a,b,IF(ISOMITTED(b),a,a+b))') | Out-Null
    $taskSheet.Range('B4').Formula2 = '=ProbeOptional(7)'
    $taskSheet.Range('B5').Formula2 = '=ProbeOptional(7,)'
    $taskSheet.Range('B6').Formula2 = '=ISTEXT(LAMBDA(x,x))'
    $taskSheet.Range('B7').Formula2 = '=LET(key,LAMBDA(x,--TEXTBEFORE(TEXTAFTER(x,"x"),"mm.")),MAP(A1,key))'
    $taskSheet.Calculate()
    [PSCustomObject]@{PassedLambda=$taskSheet.Range('B1').Text; EvaluateInUdf=$taskSheet.Range('B2').Text; NativeLambda=$taskSheet.Range('B3').Text; OptionalTrailing=$taskSheet.Range('B4').Text; OptionalExplicit=$taskSheet.Range('B5').Text; LambdaIsText=$taskSheet.Range('B6').Text; LambdaMap=$taskSheet.Range('B7').Text} | ConvertTo-Json
}
finally {
    if ($null -ne $taskBook) { $taskBook.Close($false) | Out-Null }
    if ($null -ne $taskExcel) { $taskExcel.Quit() }
}
