Attribute VB_Name = "A_FUNC_PivotValue_V1"
Option Explicit

' Display original values at each row/column intersection, without counting
' or summing them. Equal repeated values are shown once. Conflicting values
' are all shown in the same cell, prefixed with a warning symbol.
'
' =PIVOTVALUE_V1(Heading,RowRange,ColumnRange,ValueRange,[RowSort=1],[ColumnSort=1])
' Example: =PIVOTVALUE_V1("SSSS",I3:I470,G3:G470,H3:H470,1,1)
' RowSort/ColumnSort: 0 = first-seen, 1 = ascending, -1 = descending.
' The three input ranges must be contiguous single columns with equal rows.
' Blank row/column keys are skipped; blank values leave empty cells. Zero is valid.
' Source errors are returned as Excel errors. No valid values returns "".

Public Function PIVOTVALUE_V1( _
    ByVal Heading As Variant, _
    ByVal RowRange As Range, _
    ByVal ColumnRange As Range, _
    ByVal ValueRange As Range, _
    Optional ByVal RowSort As Long = 1, _
    Optional ByVal ColumnSort As Long = 1) As Variant

    Dim rowData As Variant
    Dim columnData As Variant
    Dim valueData As Variant
    Dim rowMap As Object
    Dim columnMap As Object
    Dim intersections As Object
    Dim rowList As Collection
    Dim columnList As Collection
    Dim distinctValues As Collection
    Dim rowValues() As Variant
    Dim columnValues() As Variant
    Dim rowIds() As Long
    Dim columnIds() As Long
    Dim result() As Variant
    Dim rowValue As Variant
    Dim columnValue As Variant
    Dim cellValue As Variant
    Dim existingValue As Variant
    Dim headingValue As Variant
    Dim rowKey As String
    Dim columnKey As String
    Dim intersectionKey As String
    Dim conflictText As String
    Dim caller As Range
    Dim gridSheet As Worksheet
    Dim sourceRow As Long
    Dim rowId As Long
    Dim columnId As Long
    Dim outputRow As Long
    Dim outputColumn As Long
    Dim headerRows As Long
    Dim i As Long
    Dim j As Long
    Dim found As Boolean

    On Error GoTo InvalidInput
    PIVOTVALUE_V1 = CVErr(xlErrValue)

    If RowRange Is Nothing Or ColumnRange Is Nothing Or ValueRange Is Nothing Then GoTo InvalidReference
    If RowSort < -1 Or RowSort > 1 Or ColumnSort < -1 Or ColumnSort > 1 Then Exit Function
    If RowRange.Areas.Count <> 1 Or ColumnRange.Areas.Count <> 1 _
        Or ValueRange.Areas.Count <> 1 Then GoTo InvalidReference
    If RowRange.Columns.CountLarge <> 1 Or ColumnRange.Columns.CountLarge <> 1 _
        Or ValueRange.Columns.CountLarge <> 1 Then GoTo InvalidReference
    If RowRange.Rows.CountLarge <> ColumnRange.Rows.CountLarge _
        Or RowRange.Rows.CountLarge <> ValueRange.Rows.CountLarge Then GoTo InvalidReference

    If IsObject(Heading) Then
        If Not TypeOf Heading Is Range Then Exit Function
        If Heading.Cells.CountLarge <> 1 Then Exit Function
        headingValue = Heading.Value2
    Else
        headingValue = Heading
    End If
    If IsError(headingValue) Then Exit Function
    If IsArray(headingValue) Then Exit Function
    If IsNull(headingValue) Then Exit Function
    headerRows = 1
    If Len(CStr(headingValue)) > 0 Then headerRows = 2

    Set gridSheet = RowRange.Worksheet
    On Error Resume Next
    Set caller = Application.Caller
    On Error GoTo InvalidInput
    If Not caller Is Nothing Then Set gridSheet = caller.Worksheet

    rowData = RowRange.Value2
    columnData = ColumnRange.Value2
    valueData = ValueRange.Value2

    Set rowMap = CreateObject("Scripting.Dictionary")
    Set columnMap = CreateObject("Scripting.Dictionary")
    Set intersections = CreateObject("Scripting.Dictionary")
    rowMap.CompareMode = vbTextCompare
    columnMap.CompareMode = vbTextCompare
    Set rowList = New Collection
    Set columnList = New Collection

    For sourceRow = 1 To CLng(RowRange.Rows.CountLarge)
        rowValue = PivotValueCell(rowData, sourceRow)
        columnValue = PivotValueCell(columnData, sourceRow)
        cellValue = PivotValueCell(valueData, sourceRow)

        If IsError(rowValue) Then
            PIVOTVALUE_V1 = rowValue
            Exit Function
        End If
        If IsError(columnValue) Then
            PIVOTVALUE_V1 = columnValue
            Exit Function
        End If
        If IsError(cellValue) Then
            PIVOTVALUE_V1 = cellValue
            Exit Function
        End If

        If Not PivotValueBlank(rowValue) And Not PivotValueBlank(columnValue) Then

            rowKey = PivotValueKey(rowValue)
            columnKey = PivotValueKey(columnValue)

            If Not rowMap.Exists(rowKey) Then
                rowId = rowList.Count + 1
                rowMap.Add rowKey, rowId
                rowList.Add rowValue
            Else
                rowId = rowMap(rowKey)
            End If

            If Not columnMap.Exists(columnKey) Then
                columnId = columnList.Count + 1
                columnMap.Add columnKey, columnId
                columnList.Add columnValue
            Else
                columnId = columnMap(columnKey)
            End If

            If Not PivotValueBlank(cellValue) Then
                intersectionKey = CStr(rowId) & "|" & CStr(columnId)
                If intersections.Exists(intersectionKey) Then
                    Set distinctValues = intersections(intersectionKey)
                Else
                    Set distinctValues = New Collection
                    intersections.Add intersectionKey, distinctValues
                End If

                found = False
                For Each existingValue In distinctValues
                    If PivotValueEqual(existingValue, cellValue) Then
                        found = True
                        Exit For
                    End If
                Next existingValue
                If Not found Then distinctValues.Add cellValue
            End If
        End If
    Next sourceRow

    If rowList.Count = 0 Then
        PIVOTVALUE_V1 = vbNullString
        Exit Function
    End If

    If rowList.Count > gridSheet.Rows.Count - headerRows _
        Or columnList.Count >= gridSheet.Columns.Count Then
        PIVOTVALUE_V1 = CVErr(xlErrNum)
        Exit Function
    End If

    ReDim rowValues(1 To rowList.Count)
    ReDim rowIds(1 To rowList.Count)
    For i = 1 To rowList.Count
        rowValues(i) = rowList(i)
        rowIds(i) = i
    Next i
    ReDim columnValues(1 To columnList.Count)
    ReDim columnIds(1 To columnList.Count)
    For i = 1 To columnList.Count
        columnValues(i) = columnList(i)
        columnIds(i) = i
    Next i

    If RowSort <> 0 Then PivotValueSort rowValues, rowIds, RowSort
    If ColumnSort <> 0 Then PivotValueSort columnValues, columnIds, ColumnSort

    ReDim result(1 To headerRows + rowList.Count, 1 To columnList.Count + 1)
    For i = 1 To UBound(result, 1)
        For j = 1 To UBound(result, 2)
            result(i, j) = vbNullString
        Next j
    Next i

    If headerRows = 2 Then result(1, 1) = headingValue
    result(headerRows, 1) = "NAME"
    For j = 1 To columnList.Count
        result(headerRows, j + 1) = columnValues(j)
    Next j

    For i = 1 To rowList.Count
        outputRow = headerRows + i
        result(outputRow, 1) = rowValues(i)
        For j = 1 To columnList.Count
            outputColumn = j + 1
            intersectionKey = CStr(rowIds(i)) & "|" & CStr(columnIds(j))
            If intersections.Exists(intersectionKey) Then
                Set distinctValues = intersections(intersectionKey)
                If distinctValues.Count = 1 Then
                    result(outputRow, outputColumn) = distinctValues(1)
                Else
                    conflictText = ChrW$(&H26A0) & " "
                    For sourceRow = 1 To distinctValues.Count
                        If sourceRow > 1 Then conflictText = conflictText & " / "
                        conflictText = conflictText & CStr(distinctValues(sourceRow))
                    Next sourceRow
                    If Len(conflictText) > 32767 Then
                        PIVOTVALUE_V1 = CVErr(xlErrNum)
                        Exit Function
                    End If
                    result(outputRow, outputColumn) = conflictText
                End If
            End If
        Next j
    Next i

    PIVOTVALUE_V1 = result
    Exit Function

InvalidReference:
    PIVOTVALUE_V1 = CVErr(xlErrRef)
    Exit Function

InvalidInput:
    If Err.Number = 6 Or Err.Number = 7 Then
        PIVOTVALUE_V1 = CVErr(xlErrNum)
    Else
        PIVOTVALUE_V1 = CVErr(xlErrValue)
    End If
End Function

Private Function PivotValueCell(ByRef data As Variant, ByVal rowNumber As Long) As Variant
    If IsArray(data) Then
        PivotValueCell = data(rowNumber, 1)
    Else
        PivotValueCell = data
    End If
End Function

Private Function PivotValueBlank(ByVal value As Variant) As Boolean
    If IsNull(value) Then
        PivotValueBlank = True
    ElseIf IsEmpty(value) Then
        PivotValueBlank = True
    Else
        PivotValueBlank = (Len(Trim$(CStr(value))) = 0)
    End If
End Function

Private Function PivotValueKey(ByVal value As Variant) As String
    PivotValueKey = TypeName(value) & "|" & CStr(value)
End Function

Private Function PivotValueEqual(ByVal firstValue As Variant, ByVal secondValue As Variant) As Boolean
    If VarType(firstValue) <> vbBoolean And VarType(secondValue) <> vbBoolean _
        And IsNumeric(firstValue) And IsNumeric(secondValue) Then
        PivotValueEqual = (CDbl(firstValue) = CDbl(secondValue))
    Else
        PivotValueEqual = (StrComp(CStr(firstValue), CStr(secondValue), vbBinaryCompare) = 0)
    End If
End Function

Private Sub PivotValueSort( _
    ByRef values() As Variant, ByRef ids() As Long, ByVal direction As Long)

    Dim i As Long
    Dim j As Long
    Dim heldValue As Variant
    Dim heldId As Long

    For i = LBound(values) + 1 To UBound(values)
        heldValue = values(i)
        heldId = ids(i)
        j = i - 1
        Do While j >= LBound(values)
            If PivotValueCompare(values(j), heldValue) * direction <= 0 Then Exit Do
            values(j + 1) = values(j)
            ids(j + 1) = ids(j)
            j = j - 1
        Loop
        values(j + 1) = heldValue
        ids(j + 1) = heldId
    Next i
End Sub

Private Function PivotValueCompare(ByVal firstValue As Variant, ByVal secondValue As Variant) As Long
    If IsNumeric(firstValue) And IsNumeric(secondValue) Then
        If CDbl(firstValue) < CDbl(secondValue) Then
            PivotValueCompare = -1
        ElseIf CDbl(firstValue) > CDbl(secondValue) Then
            PivotValueCompare = 1
        End If
    Else
        PivotValueCompare = Sgn(StrComp( _
            CStr(firstValue), CStr(secondValue), vbTextCompare))
    End If
End Function
