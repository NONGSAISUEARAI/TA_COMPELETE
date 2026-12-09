Attribute VB_Name = "A_FUNC_FORCSV"
Option Explicit

' Join ranges, calculated formula results, scalars, and dynamic arrays.
' =FORCSV(A1:D1,E1:G1,",",TRUE)
' =FORCSV(TEXTBEFORE(A1,"-"),B1:C1,",",TRUE)
' =FORCSV(A1:D1,IF(E1="","",UPPER(E1))," | ",FALSE)
'
' The first argument is always data. In additional arguments, the final
' Boolean is RemoveBlank (default TRUE). The final text argument before it
' is Separator (default comma). Supply Separator explicitly when adding a
' formula that returns text, so its result is not mistaken for Separator.
' The one legacy text separator can appear before or after additional ranges.
' Range and array values are read in row-major order. Errors propagate.

Public Function FORCSV( _
    ByVal SourceValue As Variant, _
    ParamArray AdditionalArguments() As Variant) As Variant

    Dim argumentCount As Long
    Dim lastArgument As Long
    Dim separatorIndex As Long
    Dim stringCount As Long
    Dim separator As String
    Dim removeBlank As Boolean
    Dim result As String
    Dim isFirstOutput As Boolean
    Dim errorValue As Variant
    Dim currentValue As Variant
    Dim i As Long

    On Error GoTo InvalidInput
    separator = ","
    removeBlank = True
    isFirstOutput = True
    separatorIndex = -1

    On Error Resume Next
    argumentCount = UBound(AdditionalArguments) - LBound(AdditionalArguments) + 1
    If Err.Number <> 0 Then argumentCount = 0
    Err.Clear
    On Error GoTo InvalidInput

    lastArgument = argumentCount - 1
    If lastArgument >= 0 Then
        If Not IsObject(AdditionalArguments(lastArgument)) Then
            currentValue = AdditionalArguments(lastArgument)
            If VarType(currentValue) = vbBoolean Then
                removeBlank = CBool(currentValue)
                lastArgument = lastArgument - 1
            End If
        End If
    End If

    ' Keep the historical single-string separator in any argument position.
    ' With several text values, the final text value is the separator.
    For i = 0 To lastArgument
        If Not IsObject(AdditionalArguments(i)) Then
            currentValue = AdditionalArguments(i)
            If VarType(currentValue) = vbString Then
                stringCount = stringCount + 1
                separatorIndex = i
            End If
        End If
    Next i
    If stringCount > 0 Then separator = CStr(AdditionalArguments(separatorIndex))

    If Not ForCsvAppendSource( _
        SourceValue, result, isFirstOutput, separator, removeBlank, errorValue) Then
        FORCSV = errorValue
        Exit Function
    End If

    For i = 0 To lastArgument
        If i <> separatorIndex Then
            If Not ForCsvAppendSource( _
                AdditionalArguments(i), result, isFirstOutput, _
                separator, removeBlank, errorValue) Then
                FORCSV = errorValue
                Exit Function
            End If
        End If
    Next i

    FORCSV = result
    Exit Function

InvalidInput:
    FORCSV = CVErr(xlErrValue)
End Function

Private Function ForCsvAppendSource( _
    ByVal source As Variant, _
    ByRef result As String, _
    ByRef isFirstOutput As Boolean, _
    ByVal separator As String, _
    ByVal removeBlank As Boolean, _
    ByRef errorValue As Variant) As Boolean

    Dim sourceRange As Range
    Dim cell As Range
    Dim i As Long
    Dim j As Long
    Dim dimensions As Long

    On Error GoTo InvalidSource

    If IsObject(source) Then
        If TypeName(source) <> "Range" Then GoTo InvalidSource
        Set sourceRange = source
        If sourceRange Is Nothing Then GoTo InvalidSource
        For Each cell In sourceRange.Cells
            If Not ForCsvAppendScalar( _
                cell.Value2, result, isFirstOutput, _
                separator, removeBlank, errorValue) Then Exit Function
        Next cell
    ElseIf IsArray(source) Then
        dimensions = ForCsvArrayDimensions(source)
        If dimensions = 1 Then
            For i = LBound(source, 1) To UBound(source, 1)
                If Not ForCsvAppendScalar( _
                    source(i), result, isFirstOutput, _
                    separator, removeBlank, errorValue) Then Exit Function
            Next i
        ElseIf dimensions = 2 Then
            For i = LBound(source, 1) To UBound(source, 1)
                For j = LBound(source, 2) To UBound(source, 2)
                    If Not ForCsvAppendScalar( _
                        source(i, j), result, isFirstOutput, _
                        separator, removeBlank, errorValue) Then Exit Function
                Next j
            Next i
        Else
            GoTo InvalidSource
        End If
    Else
        If Not ForCsvAppendScalar( _
            source, result, isFirstOutput, _
            separator, removeBlank, errorValue) Then Exit Function
    End If

    ForCsvAppendSource = True
    Exit Function

InvalidSource:
    errorValue = CVErr(xlErrValue)
End Function

Private Function ForCsvAppendScalar( _
    ByVal value As Variant, _
    ByRef result As String, _
    ByRef isFirstOutput As Boolean, _
    ByVal separator As String, _
    ByVal removeBlank As Boolean, _
    ByRef errorValue As Variant) As Boolean

    Dim hasValue As Boolean

    If IsError(value) Then
        errorValue = value
        Exit Function
    End If
    If IsObject(value) Or IsArray(value) Then
        errorValue = CVErr(xlErrValue)
        Exit Function
    End If
    If Not IsNull(value) Then
        If Not IsEmpty(value) Then hasValue = (Len(CStr(value)) > 0)
    End If

    If hasValue Or Not removeBlank Then
        If Not isFirstOutput Then result = result & separator
        If hasValue Then result = result & CStr(value)
        isFirstOutput = False
    End If
    ForCsvAppendScalar = True
End Function

Private Function ForCsvArrayDimensions(ByRef values As Variant) As Long
    Dim bound As Long
    Dim dimension As Long

    On Error GoTo Done
    For dimension = 1 To 3
        bound = UBound(values, dimension)
        ForCsvArrayDimensions = dimension
    Next dimension
Done:
End Function
