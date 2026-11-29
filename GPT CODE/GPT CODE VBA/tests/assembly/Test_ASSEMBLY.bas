Attribute VB_Name = "Test_ASSEMBLY"
Option Explicit
Private checks As Long

Public Function RunAssemblyTests() As String
    Dim ws As Worksheet
    Dim actual As Variant
    Dim name As String
    On Error GoTo Failed
    checks = 0
    Set ws = ThisWorkbook.Worksheets(1)
    name = "AL.2.0mm.thk.Sheet\P200x1044mm."
    ws.Range("N4").Value2 = name
    ws.Range("N5").Value2 = "AL.2.0mm.thk.Sheet\P200x1138mm."
    ws.Range("O3").Value2 = "C"
    ws.Range("P3").Value2 = "LC"
    ws.Range("Q3").Value2 = "RC"
    ws.Range("R3").Value2 = "C"
    ws.Range("O4").Value2 = 8
    ws.Range("P4:Q4").Value2 = 4
    ws.Range("R5").Value2 = 4
    actual = ASSEMBLY(ws.Range("N4:N5"), ws.Range("O3:R3"), ws.Range("O4:R5"))
    Equal UBound(actual, 1), 4
    Equal UBound(actual, 2), 2
    Equal actual(1, 1), name & " / C"
    Equal actual(2, 1), name & " / LC"
    Equal actual(3, 1), name & " / RC"
    Equal actual(4, 1), "AL.2.0mm.thk.Sheet\P200x1138mm. / C"
    Equal actual(1, 2), 8
    Equal actual(2, 2), 4
    Equal actual(3, 2), 4
    Equal actual(4, 2), 4
    Equal VarType(actual(1, 2)), vbDouble

    actual = ASSEMBLY(ws.Range("N4"), ws.Range("O3"), ws.Range("O4"), " | ")
    Equal actual(1, 1), name & " | C"
    Equal actual(1, 2), 8
    ws.Range("A1").Formula2 = "=ASSEMBLY(N4:N5,O3:R3,O4:R5)"
    ws.Calculate
    Equal ws.Range("A1").Value2, name & " / C"
    Equal ws.Range("A4").Value2, "AL.2.0mm.thk.Sheet\P200x1138mm. / C"
    Equal ws.Range("B1").Value2, 8
    Equal ws.Range("B4").Value2, 4
    Equal ws.Range("A1").SpillingToRange.Rows.Count, 4
    Equal ws.Range("A1").SpillingToRange.Columns.Count, 2
    Equal ws.Evaluate("SUM(B1:B4)"), 20
    ws.Range("A1").Formula2 = "=LET(items,ASSEMBLY(N4:N5,O3:R3,O4:R5)," _
        & "names,INDEX(items,0,1),pos,FIND(""x"",names)+1," _
        & "sizes,--MID(names,pos,FIND(""mm"",names,pos)-pos),SORTBY(items,sizes,-1))"
    ws.Calculate
    Equal ws.Range("A1").Value2, "AL.2.0mm.thk.Sheet\P200x1138mm. / C"
    Equal ws.Range("B1").Value2, 4
    ws.Range("A1").ClearContents

    ws.Range("O4").Value2 = 0
    ws.Range("P4").Value2 = -2
    ws.Range("Q4").Value2 = 0.5
    ws.Range("R4").NumberFormat = "@"
    ws.Range("R4").Value2 = "04"
    actual = ASSEMBLY(ws.Range("N4"), ws.Range("O3:R3"), ws.Range("O4:R4"))
    Equal actual(1, 1), name & " / C"
    Equal actual(2, 1), name & " / LC"
    Equal actual(3, 1), name & " / RC"
    Equal actual(4, 1), name & " / C"
    Equal actual(1, 2), 0
    Equal actual(2, 2), -2
    Equal actual(3, 2), 0.5
    Equal actual(4, 2), 4
    Equal VarType(actual(4, 2)), vbDouble

    ExpectError ASSEMBLY(ws.Range("N4:N5"), ws.Range("O3:R3"), ws.Range("O4:R4")), xlErrRef
    ExpectError ASSEMBLY(ws.Range("N4:N5"), ws.Range("O3:O4"), ws.Range("O4:P5")), xlErrRef
    ExpectError ASSEMBLY(Application.Union(ws.Range("N4"), ws.Range("N6")), _
        ws.Range("O3"), ws.Range("O4:O5")), xlErrRef

    ws.Range("O4").Value2 = "bad"
    ExpectError ASSEMBLY(ws.Range("N4"), ws.Range("O3"), ws.Range("O4")), xlErrValue
    ws.Range("O4").Value2 = True
    ExpectError ASSEMBLY(ws.Range("N4"), ws.Range("O3"), ws.Range("O4")), xlErrValue
    ws.Range("O4").Value2 = CVErr(xlErrNA)
    ExpectError ASSEMBLY(ws.Range("N4"), ws.Range("O3"), ws.Range("O4")), xlErrNA
    ws.Range("O4").Value2 = 8
    ws.Range("N4").ClearContents
    ExpectError ASSEMBLY(ws.Range("N4"), ws.Range("O3"), ws.Range("O4")), xlErrValue
    ws.Range("N4").Value2 = name
    ws.Range("O3").ClearContents
    ExpectError ASSEMBLY(ws.Range("N4"), ws.Range("O3"), ws.Range("O4")), xlErrValue
    ws.Range("O3").Value2 = CVErr(xlErrRef)
    ExpectError ASSEMBLY(ws.Range("N4"), ws.Range("O3"), ws.Range("O4")), xlErrRef

    ws.Range("O4:R5").ClearContents
    actual = ASSEMBLY(ws.Range("N4:N5"), ws.Range("O3:R3"), ws.Range("O4:R5"))
    Equal actual, ""
    ws.Range("O4").Formula2 = "="""""
    actual = ASSEMBLY(ws.Range("N4"), ws.Range("O3"), ws.Range("O4"))
    Equal actual, ""

    ws.Range("N4").Value2 = String$(20000, "A")
    ws.Range("O3").Value2 = String$(20000, "B")
    ws.Range("O4").Value2 = 1
    ExpectError ASSEMBLY(ws.Range("N4"), ws.Range("O3"), ws.Range("O4")), xlErrNum
    TestAssemblySorting ws
    RunAssemblyTests = "PASS: " & checks & " checks, including actual worksheet spill"
    Exit Function
Failed:
    RunAssemblyTests = "FAIL after " & checks & " checks: " & Err.Number & " " & Err.Description
End Function

Private Sub TestAssemblySorting(ByVal ws As Worksheet)
    Dim actual As Variant
    Dim key As String
    key = "LAMBDA(x,--TEXTBEFORE(TEXTAFTER(x,""x""),""mm.""))"
    ws.Cells.Clear
    ws.Range("O3").Value2 = "C"
    ws.Range("N4").Value2 = "P200x1200mm."
    ws.Range("N5").Value2 = "P200x936mm."
    ws.Range("N6:N7").Value2 = "P200x1044mm."
    ws.Range("O4").Value2 = 12
    ws.Range("O5").Value2 = 9
    ws.Range("O6").Value2 = 10
    ws.Range("O7").Value2 = 11
    actual = ASSEMBLY(ws.Range("N4:N7"), ws.Range("O3"), ws.Range("O4:O7"), key, 1)
    Equal actual(1, 1), "P200x936mm. / C"
    Equal actual(1, 2), 9
    Equal actual(2, 2), 10
    Equal actual(3, 2), 11
    Equal actual(4, 2), 12
    ws.Range("A1").Formula2 = "=ASSEMBLY(N4:N7,O3,O4:O7," & key & ",1)"
    ws.Calculate
    Equal ws.Range("A1").Value2, "P200x936mm. / C"
    Equal ws.Range("B1").Value2, 9
    Equal ws.Range("B2").Value2, 10
    Equal ws.Range("B3").Value2, 11
    Equal ws.Range("B4").Value2, 12
    Equal ws.Range("A1").SpillingToRange.Columns.Count, 2
    ws.Range("A1").Formula2 = "=ASSEMBLY(N4:N7,O3,O4:O7," & key & ",-1)"
    ws.Calculate
    Equal ws.Range("B1").Value2, 12
    Equal ws.Range("B4").Value2, 9
    ws.Range("A1").Formula2 = "=ASSEMBLY(N4:N7,O3,O4:O7,LAMBDA(x,NA()),0)"
    ws.Calculate
    Equal ws.Range("B1").Value2, 12
    Equal ws.Range("B2").Value2, 9
    ws.Range("A1").ClearContents

    actual = ASSEMBLY(ws.Range("N4:N7"), ws.Range("O3"), ws.Range("O4:O7"), , -1)
    Equal actual(1, 1), "P200x936mm. / C"
    actual = ASSEMBLY(ws.Range("N4"), ws.Range("O3"), ws.Range("O4"), "abc")
    Equal actual(1, 1), "P200x1200mm.abcC"
    ExpectError ASSEMBLY(ws.Range("N4:N7"), ws.Range("O3"), ws.Range("O4:O7"), key, 2), xlErrValue
    ExpectError ASSEMBLY(ws.Range("N4:N7"), ws.Range("O3"), ws.Range("O4:O7"), "LAMBDA(x,NA())", 1), xlErrNA
    ws.Range("D1").Value2 = -1
    actual = ASSEMBLY(ws.Range("N4:N7"), ws.Range("O3"), ws.Range("O4:O7"), key, ws.Range("D1"))
    Equal actual(1, 2), 12
    Equal ws.Range("D1").Value2, -1

    ws.Parent.Names.Add Name:="AssemblySizeKeyTest", RefersTo:="=" & key
    ws.Range("A1").Formula2 = "=ASSEMBLY(N4:N7,O3,O4:O7,AssemblySizeKeyTest,1)"
    ws.Calculate
    Equal ws.Range("B1").Value2, 9
    ws.Range("A1").Formula2 = "=SORT(ASSEMBLY(N4:N7,O3,O4:O7," & key & ",1),2,1)"
    ws.Calculate
    Equal ws.Range("B1").Value2, 9
    ws.Range("A1").ClearContents
    ws.Range("N4").Value2 = "AL.2.0mm.thk.Sheet\P200x1200mm."
    ws.Range("N5").Value2 = "AL.2.0mm.thk.Sheet\P200x936mm."
    ws.Range("N6:N7").Value2 = "AL.2.0mm.thk.Sheet\P200x1044mm."
    ws.Range("A1").Formula2 = "=ASSEMBLY(N4:N7,O3,O4:O7," & key & ",1)"
    ws.Calculate
    Equal ws.Range("B1").Value2, 9
    ws.Range("A1").Formula2 = "=ASSEMBLY(" & vbLf _
        & "    N4:N7," & vbLf & "    O3," & vbLf & "    O4:O7," & vbLf _
        & "    " & key & "," & vbLf & "    1" & vbLf & ")"
    ws.Calculate
    Equal ws.Range("A1").Value2, "AL.2.0mm.thk.Sheet\P200x936mm. / C"
    Equal ws.Range("B1").Value2, 9
    ws.Range("A1").Formula2 = "=ASSEMBLY(" & vbLf _
        & "    N4:N7," & vbLf & "    O3," & vbLf & "    O4:O7," & vbLf _
        & "    LAMBDA(" & vbLf & "x," & vbLf _
        & "--TEXTBEFORE(TEXTAFTER(x,""x""),""mm.""))," & vbLf & "    -1" & vbLf & ")"
    ws.Calculate
    Equal ws.Range("A1").Value2, "AL.2.0mm.thk.Sheet\P200x1200mm. / C"
    Equal ws.Range("B1").Value2, 12
    ws.Range("A1").ClearContents
    actual = ASSEMBLY(ws.Range("N4:N7"), ws.Range("O3"), ws.Range("O4:O7"), _
        vbCrLf & vbTab & key & vbCrLf, -1)
    Equal actual(1, 1), "AL.2.0mm.thk.Sheet\P200x1200mm. / C"
    Equal actual(1, 2), 12
End Sub

Private Sub Equal(ByVal actual As Variant, ByVal expected As Variant)
    checks = checks + 1
    If IsError(actual) Then Err.Raise vbObjectError + 1, , "Unexpected Excel error"
    If CStr(actual) <> CStr(expected) Then
        Err.Raise vbObjectError + 2, , "Expected [" & CStr(expected) & "] got [" & CStr(actual) & "]"
    End If
End Sub

Private Sub ExpectError(ByVal actual As Variant, ByVal expected As Long)
    checks = checks + 1
    If Not IsError(actual) Then Err.Raise vbObjectError + 3, , "Expected Excel error"
    If CStr(actual) <> CStr(CVErr(expected)) Then Err.Raise vbObjectError + 4, , "Wrong Excel error"
End Sub
