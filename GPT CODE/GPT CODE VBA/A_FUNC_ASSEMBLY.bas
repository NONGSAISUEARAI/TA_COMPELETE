Attribute VB_Name = "A_FUNC_ASSEMBLY"
Option Explicit

' Flatten a summary matrix to two columns (one item per quantity cell).
' =ASSEMBLY(PartNameRange,PositionRange,QuantityRange)
' =ASSEMBLY(PartNameRange,PositionRange,QuantityRange,SortKey,SortOrder)
' =ASSEMBLY(N4:N24,O3,O4:O24,LAMBDA(x,--TEXTBEFORE(TEXTAFTER(x,"x"),"mm.")),1)
' SortKey receives the full text from output column 1. SortOrder is 1 for
' ascending, -1 for descending, or 0 to keep the original table order.
' Omitting both sorting arguments keeps the original order.
' Optional argument 6 is Separator (default " / "). Legacy argument 4
' separators such as " | " still work when argument 5 is omitted.
'
' VBA cannot receive a native Excel LAMBDA value. For a worksheet formula
' containing ONE ASSEMBLY call, this module reads argument 4 from Formula2
' and evaluates it in the caller sheet. Use a self-contained LAMBDA or a
' workbook/sheet-defined LAMBDA name; surrounding LET-local variables are
' not available during this evaluation. Use worksheet references instead.
' A quoted LAMBDA formula string also works (including direct VBA calls).
' Sort expressions use Worksheet.Evaluate and its 255-character limit,
' including the quoted item text. Unsupported expressions return #VALUE!.
'
' Example layout (adjust row numbers to your own sheet):
' N4:N24 = part names; O3:W3 = C/LC/RC headers; O4:W24 = quantities.
' =ASSEMBLY(N4:N24,O3:W3,O4:W24)
' Output column 1: AL.2.0mm.thk.Sheet\P200x1044mm. / C
' Output column 2: 8 (numeric, usable in SUM and other calculations).
' Separator joins the part name and position in column 1 only.
'
' PartNameRange must be one column; PositionRange must be one row.
' QuantityRange must have matching row and column counts. All ranges must
' be contiguous. Supply only the position header row, not the project row.
' Read left to right within each part, then move to the next part.
' Repeated positions from different project columns stay separate items.
' Blank/empty-string quantities are skipped. Zero, negative and decimal
' quantities are included. Numeric text is accepted and converted to a number.
' Nonblank nonnumeric quantities or missing part/position labels: #VALUE!.
' Incompatible shapes or multi-area ranges: #REF!. Source errors propagate.
' Too many output items or a text line exceeding the cell limit: #NUM!.
' No quantities: returns "". Otherwise returns a two-column spill array.
Public Function ASSEMBLY( _
    ByVal PartNameRange As Range, _
    ByVal PositionRange As Range, _
    ByVal QuantityRange As Range, _
    Optional ByVal SortKey As Variant, _
    Optional ByVal SortOrder As Variant, _
    Optional ByVal Separator As String = " / ") As Variant

    Dim partData As Variant
    Dim positionData As Variant
    Dim quantityData As Variant
    Dim partValue As Variant
    Dim positionValue As Variant
    Dim quantityValue As Variant
    Dim result() As Variant
    Dim callerRange As Range
    Dim rowCount As Long
    Dim columnCount As Long
    Dim maximumItems As Long
    Dim itemCount As Long
    Dim outputRow As Long
    Dim rowIndex As Long
    Dim columnIndex As Long
    Dim pass As Long
    Dim line As String
    Dim sortExpression As String
    Dim direction As Long
    Dim useSort As Boolean
    Dim evaluationSheet As Worksheet

    On Error GoTo InvalidArguments
    ASSEMBLY = CVErr(xlErrValue)
    If PartNameRange Is Nothing Then Exit Function
    If PositionRange Is Nothing Then Exit Function
    If QuantityRange Is Nothing Then Exit Function

    If Not IsMissing(SortOrder) Then
        If Not AssemblySortDirection(SortOrder, direction) Then Exit Function
        useSort = (direction <> 0)
    ElseIf Not IsMissing(SortKey) Then
        direction = 1
        useSort = True
    End If

    If PartNameRange.Areas.Count <> 1 Or PositionRange.Areas.Count <> 1 _
        Or QuantityRange.Areas.Count <> 1 Then
        ASSEMBLY = CVErr(xlErrRef)
        Exit Function
    End If
    If PartNameRange.Columns.Count <> 1 Or PositionRange.Rows.Count <> 1 Then
        ASSEMBLY = CVErr(xlErrRef)
        Exit Function
    End If
    rowCount = PartNameRange.Rows.Count
    columnCount = PositionRange.Columns.Count
    If QuantityRange.Rows.Count <> rowCount _
        Or QuantityRange.Columns.Count <> columnCount Then
        ASSEMBLY = CVErr(xlErrRef)
        Exit Function
    End If

    maximumItems = QuantityRange.Worksheet.Rows.Count
    On Error Resume Next
    Set callerRange = Application.Caller
    On Error GoTo InvalidArguments
    If Not callerRange Is Nothing Then maximumItems = callerRange.Worksheet.Rows.Count
    Set evaluationSheet = QuantityRange.Worksheet
    If Not callerRange Is Nothing Then Set evaluationSheet = callerRange.Worksheet

    If useSort Then
        If Not IsMissing(SortKey) Then
            If IsError(SortKey) Then
                ' Excel passes a native LAMBDA as Error 2015 to a VBA UDF.
                If callerRange Is Nothing Then Exit Function
                sortExpression = AssemblyCallerSortExpression(CStr(callerRange.Cells(1, 1).Formula2))
                If Not AssemblySortExpressionValid(sortExpression) Then Exit Function
            ElseIf VarType(SortKey) = vbString Then
                sortExpression = AssemblyTrimExpression(CStr(SortKey))
                If Left$(sortExpression, 1) = "=" Then
                    sortExpression = AssemblyTrimExpression(Mid$(sortExpression, 2))
                End If
                If IsMissing(SortOrder) And UCase$(Left$(sortExpression, 7)) <> "LAMBDA(" Then
                    ' Preserve ASSEMBLY(parts,positions,quantities," | ").
                    Separator = CStr(SortKey)
                    useSort = False
                ElseIf Not AssemblySortExpressionValid(sortExpression) Then
                    Exit Function
                End If
            Else
                Exit Function
            End If
        End If
    End If

    partData = PartNameRange.Value2
    positionData = PositionRange.Value2
    quantityData = QuantityRange.Value2

    ' Pass 1 validates and counts; pass 2 fills an exactly sized output array.
    For pass = 1 To 2
        For rowIndex = 1 To rowCount
            For columnIndex = 1 To columnCount
                quantityValue = AssemblyCellValue(quantityData, rowIndex, columnIndex)
                If IsError(quantityValue) Then
                    ASSEMBLY = quantityValue
                    Exit Function
                End If

                If Not AssemblyBlank(quantityValue) Then
                    If VarType(quantityValue) = vbBoolean Then Exit Function
                    If Not IsNumeric(quantityValue) Then Exit Function
                    partValue = AssemblyCellValue(partData, rowIndex, 1)
                    positionValue = AssemblyCellValue(positionData, 1, columnIndex)
                    If IsError(partValue) Then
                        ASSEMBLY = partValue
                        Exit Function
                    End If
                    If IsError(positionValue) Then
                        ASSEMBLY = positionValue
                        Exit Function
                    End If
                    If AssemblyBlank(partValue) Or AssemblyBlank(positionValue) Then Exit Function

                    If pass = 1 Then
                        itemCount = itemCount + 1
                        If itemCount > maximumItems Then
                            ASSEMBLY = CVErr(xlErrNum)
                            Exit Function
                        End If
                    Else
                        line = Trim$(CStr(partValue)) & Separator _
                            & Trim$(CStr(positionValue))
                        If Len(line) > 32767 Then
                            ASSEMBLY = CVErr(xlErrNum)
                            Exit Function
                        End If
                        outputRow = outputRow + 1
                        result(outputRow, 1) = line
                        result(outputRow, 2) = CDbl(quantityValue)
                    End If
                End If
            Next columnIndex
        Next rowIndex

        If pass = 1 Then
            If itemCount = 0 Then
                ASSEMBLY = ""
                Exit Function
            End If
            ReDim result(1 To itemCount, 1 To 2)
        End If
    Next pass

    If useSort Then
        ASSEMBLY = AssemblySortRows(result, sortExpression, direction, evaluationSheet)
    Else
        ASSEMBLY = result
    End If
    Exit Function
InvalidArguments:
    If Err.Number = 6 Or Err.Number = 7 Then
        ASSEMBLY = CVErr(xlErrNum)
    Else
        ASSEMBLY = CVErr(xlErrValue)
    End If
End Function

Private Function AssemblySortDirection(ByVal value As Variant, ByRef direction As Long) As Boolean
    Dim scalar As Variant
    On Error GoTo InvalidDirection
    If IsObject(value) Then
        If Not TypeOf value Is Range Then Exit Function
        If value.Cells.CountLarge <> 1 Then Exit Function
        scalar = value.Value2
    Else
        scalar = value
    End If
    If IsError(scalar) Or IsArray(scalar) Or IsNull(scalar) Or IsEmpty(scalar) Then Exit Function
    If VarType(scalar) = vbBoolean Then Exit Function
    If Not IsNumeric(scalar) Then Exit Function
    If CDbl(scalar) <> -1 And CDbl(scalar) <> 0 And CDbl(scalar) <> 1 Then Exit Function
    direction = CLng(scalar)
    AssemblySortDirection = True
InvalidDirection:
End Function

Private Function AssemblySortExpressionValid(ByVal expression As String) As Boolean
    Dim i As Long
    Dim character As String
    expression = AssemblyTrimExpression(expression)
    If Len(expression) = 0 Then Exit Function
    If UCase$(Left$(expression, 7)) = "LAMBDA(" Then
        AssemblySortExpressionValid = True
        Exit Function
    End If
    ' A defined LAMBDA name may also be supplied, without function arguments.
    For i = 1 To Len(expression)
        character = Mid$(expression, i, 1)
        If Not (character Like "[A-Za-z0-9_]" Or character = ".") Then Exit Function
    Next i
    If Left$(expression, 1) Like "[0-9]" Then Exit Function
    AssemblySortExpressionValid = True
End Function

Private Function AssemblyCallerSortExpression(ByVal formula As String) As String
    Dim i As Long
    Dim start As Long
    Dim nextPosition As Long
    Dim count As Long
    Dim token As String
    Dim character As String
    Dim quote As String
    Dim expression As String
    i = 1
    Do While i <= Len(formula)
        character = Mid$(formula, i, 1)
        If Len(quote) > 0 Then
            If character = quote Then
                If Mid$(formula, i + 1, 1) = quote Then
                    i = i + 1
                Else
                    quote = ""
                End If
            End If
        ElseIf character = """" Or character = "'" Then
            quote = character
        ElseIf character Like "[A-Za-z_]" Then
            start = i
            Do While i <= Len(formula)
                character = Mid$(formula, i, 1)
                If Not (character Like "[A-Za-z0-9_]" Or character = ".") Then Exit Do
                i = i + 1
            Loop
            token = UCase$(Mid$(formula, start, i - start))
            nextPosition = i
            Do While nextPosition <= Len(formula)
                If InStr(1, " " & vbTab & vbCr & vbLf, Mid$(formula, nextPosition, 1)) = 0 Then Exit Do
                nextPosition = nextPosition + 1
            Loop
            If token = "ASSEMBLY" And Mid$(formula, nextPosition, 1) = "(" Then
                count = count + 1
                expression = AssemblyFourthArgument(formula, nextPosition)
            End If
            i = i - 1
        End If
        i = i + 1
    Loop
    ' Multiple calls could have different lambdas; never guess which to use.
    If count = 1 Then AssemblyCallerSortExpression = AssemblyTrimExpression(expression)
End Function

Private Function AssemblyTrimExpression(ByVal expression As String) As String
    Dim first As Long
    Dim last As Long
    Dim whitespace As String
    first = 1
    last = Len(expression)
    whitespace = " " & vbTab & vbCr & vbLf
    ' VBA Trim$ removes spaces only, not indentation/newlines in Formula2.
    ' Trim expression boundaries without changing quoted text inside it.
    Do While first <= last
        If InStr(1, whitespace, Mid$(expression, first, 1), vbBinaryCompare) = 0 Then Exit Do
        first = first + 1
    Loop
    Do While last >= first
        If InStr(1, whitespace, Mid$(expression, last, 1), vbBinaryCompare) = 0 Then Exit Do
        last = last - 1
    Loop
    If first <= last Then AssemblyTrimExpression = Mid$(expression, first, last - first + 1)
End Function

Private Function AssemblyFourthArgument(ByVal formula As String, ByVal opening As Long) As String
    Dim i As Long
    Dim depth As Long
    Dim braces As Long
    Dim brackets As Long
    Dim argument As Long
    Dim start As Long
    Dim character As String
    Dim quote As String
    depth = 1
    argument = 1
    start = opening + 1
    i = start
    Do While i <= Len(formula)
        character = Mid$(formula, i, 1)
        If Len(quote) > 0 Then
            If character = quote Then
                If Mid$(formula, i + 1, 1) = quote Then
                    i = i + 1
                Else
                    quote = ""
                End If
            End If
        Else
            Select Case character
                Case """", "'": quote = character
                Case "[": brackets = brackets + 1
                Case "]": brackets = brackets - 1
                Case "{": braces = braces + 1
                Case "}": braces = braces - 1
                Case "(": If brackets = 0 Then depth = depth + 1
                Case ")"
                    If brackets = 0 Then depth = depth - 1
                    If depth = 0 Then
                        If argument = 4 Then AssemblyFourthArgument = Mid$(formula, start, i - start)
                        Exit Function
                    End If
                Case ","
                    If depth = 1 And braces = 0 And brackets = 0 Then
                        If argument = 4 Then
                            AssemblyFourthArgument = Mid$(formula, start, i - start)
                            Exit Function
                        End If
                        argument = argument + 1
                        start = i + 1
                    End If
            End Select
        End If
        i = i + 1
    Loop
End Function

Private Function AssemblySortRows( _
    ByRef data() As Variant, ByVal expression As String, _
    ByVal direction As Long, ByVal sheet As Worksheet) As Variant

    Dim keys() As Variant
    Dim indices() As Long
    Dim sorted() As Variant
    Dim cache As Object
    Dim item As String
    Dim formula As String
    Dim key As Variant
    Dim count As Long
    Dim i As Long
    On Error GoTo InvalidSort
    AssemblySortRows = CVErr(xlErrValue)
    count = UBound(data, 1)
    ReDim keys(1 To count)
    ReDim indices(1 To count)
    ReDim sorted(1 To count, 1 To 2)
    Set cache = CreateObject("Scripting.Dictionary")
    For i = 1 To count
        item = CStr(data(i, 1))
        If Len(expression) = 0 Then
            key = item
        ElseIf cache.Exists(item) Then
            key = cache(item)
        Else
            formula = expression & "(""" & Replace(item, """", """""") & """)"
            If Len(formula) > 255 Then Exit Function
            key = sheet.Evaluate(formula)
            If IsError(key) Then
                AssemblySortRows = key
                Exit Function
            End If
            If IsObject(key) Or IsArray(key) Or IsNull(key) Or IsEmpty(key) Then Exit Function
            If VarType(key) = vbBoolean Then Exit Function
            cache.Add item, key
        End If
        keys(i) = key
        indices(i) = i
    Next i
    AssemblySortIndices indices, keys, 1, count, direction
    For i = 1 To count
        sorted(i, 1) = data(indices(i), 1)
        sorted(i, 2) = data(indices(i), 2)
    Next i
    AssemblySortRows = sorted
    Exit Function
InvalidSort:
    AssemblySortRows = CVErr(xlErrValue)
End Function

Private Sub AssemblySortIndices( _
    ByRef indices() As Long, ByRef keys() As Variant, _
    ByVal first As Long, ByVal last As Long, ByVal direction As Long)

    Dim low As Long
    Dim high As Long
    Dim pivot As Long
    Dim temporary As Long
    If first >= last Then Exit Sub
    low = first
    high = last
    pivot = indices(first + (last - first) \ 2)
    Do While low <= high
        Do While AssemblyCompareKeys(indices(low), pivot, keys, direction) < 0
            low = low + 1
        Loop
        Do While AssemblyCompareKeys(indices(high), pivot, keys, direction) > 0
            high = high - 1
        Loop
        If low <= high Then
            temporary = indices(low)
            indices(low) = indices(high)
            indices(high) = temporary
            low = low + 1
            high = high - 1
        End If
    Loop
    If first < high Then AssemblySortIndices indices, keys, first, high, direction
    If low < last Then AssemblySortIndices indices, keys, low, last, direction
End Sub

Private Function AssemblyCompareKeys( _
    ByVal first As Long, ByVal second As Long, _
    ByRef keys() As Variant, ByVal direction As Long) As Long

    Dim comparison As Long
    If IsNumeric(keys(first)) And IsNumeric(keys(second)) Then
        If CDbl(keys(first)) < CDbl(keys(second)) Then comparison = -1
        If CDbl(keys(first)) > CDbl(keys(second)) Then comparison = 1
    Else
        comparison = Sgn(StrComp(CStr(keys(first)), CStr(keys(second)), vbTextCompare))
    End If
    If comparison <> 0 Then
        AssemblyCompareKeys = comparison * direction
    ElseIf first < second Then
        AssemblyCompareKeys = -1
    ElseIf first > second Then
        AssemblyCompareKeys = 1
    End If
End Function

Private Function AssemblyCellValue( _
    ByRef data As Variant, _
    ByVal rowIndex As Long, _
    ByVal columnIndex As Long) As Variant

    If IsArray(data) Then
        AssemblyCellValue = data(rowIndex, columnIndex)
    Else
        AssemblyCellValue = data
    End If
End Function

Private Function AssemblyBlank(ByVal value As Variant) As Boolean
    If IsNull(value) Then
        AssemblyBlank = True
    ElseIf IsEmpty(value) Then
        AssemblyBlank = True
    Else
        AssemblyBlank = (Len(Trim$(CStr(value))) = 0)
    End If
End Function
