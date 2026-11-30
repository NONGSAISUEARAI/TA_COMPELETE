Attribute VB_Name = "A_FUNC_SumUnique_V8"
Option Explicit

' =SUMUNIQUE_V8(Heading,IncludeEmpty,SumRange,Range1,SortKey1,SortOrder1,...)
' One or more Range/SortKey/SortOrder triples are required.
' Omit SortKey with an empty argument to sort by the range value itself.
' SortOrder: 0 = source order; 1 = ascending; -1 = descending.
' SortKey: a self-contained LAMBDA(x,...) or a defined LAMBDA name.
' A LAMBDA receives each unique value from its own range, not the output row.
' A native LAMBDA must occur in a formula with only one SUMUNIQUE_V8 call.
' For one range, output columns are NAME and SUM.
' IncludeEmpty has no effect when there is only one range.
' Older versions are unchanged. See UNIQUE_V8_MANUAL.md.

Public Function SUMUNIQUE_V8( _
    ByVal Heading As Variant, _
    ByVal IncludeEmpty As Variant, _
    ByVal SumRange As Range, _
    ParamArray RangeSortTriples() As Variant) As Variant

    Dim sourceRanges() As Range
    Dim sourceData() As Variant
    Dim sourceWidths() As Long
    Dim sumData As Variant
    Dim sumWidth As Long
    Dim amountValue As Variant
    Dim numericAmount As Double
    Dim sortFlags() As Long
    Dim sortExpressions() As String
    Dim valueDictionaries() As Object
    Dim valueLists() As Collection
    Dim dimensionValues() As Variant
    Dim dimensionRanks() As Variant
    Dim dimensionIds() As Variant
    Dim dimensionSizes() As Long
    Dim sourceValues() As Variant
    Dim sourceIds() As Long
    Dim horizontalIds() As Long
    Dim currentRanks() As Long
    Dim previousRanks() As Long
    Dim strides() As Long
    Dim sortedValues() As Variant
    Dim ranksById() As Long
    Dim idsByRank() As Long
    Dim tupleRanks() As Long
    Dim result() As Variant
    Dim observedColumns As Object
    Dim totals As Object
    Dim outputColumns As Object
    Dim callerRange As Range
    Dim gridSheet As Worksheet
    Dim headingValue As Variant
    Dim observedTuples As Variant
    Dim tupleIds As Variant
    Dim totalKey As Variant
    Dim valueKey As String
    Dim columnKey As String
    Dim argumentCount As Long
    Dim firstArgument As Long
    Dim dimensionCount As Long
    Dim sourceCount As Long
    Dim includeEmptyFlag As Long
    Dim headingRows As Long
    Dim headerRows As Long
    Dim maximumRows As Long
    Dim maximumColumns As Long
    Dim dataColumnCount As Long
    Dim totalRows As Long
    Dim totalColumns As Long
    Dim outputRow As Long
    Dim outputColumn As Long
    Dim separatorPosition As Long
    Dim valueId As Long
    Dim rowId As Long
    Dim sourceIndex As Long
    Dim argumentIndex As Long
    Dim dimensionIndex As Long
    Dim valueIndex As Long
    Dim columnIndex As Long
    Dim i As Long
    Dim j As Long
    Dim validRow As Boolean
    Dim prefixChanged As Boolean

    On Error GoTo InvalidArguments
    SUMUNIQUE_V8 = CVErr(xlErrValue)

    If SumRange Is Nothing Then Exit Function
    If Not TryGetSumUniqueV8Flag(IncludeEmpty, includeEmptyFlag) Then Exit Function

    If IsObject(Heading) Then
        If Not TypeOf Heading Is Range Then Exit Function
        If Heading Is Nothing Then Exit Function
        If Heading.Cells.CountLarge <> 1 Then Exit Function
        headingValue = Heading.Value2
    Else
        headingValue = Heading
    End If

    If IsError(headingValue) Then Exit Function
    If IsArray(headingValue) Then Exit Function
    If IsNull(headingValue) Then Exit Function
    If Len(CStr(headingValue)) > 0 Then headingRows = 1

    firstArgument = LBound(RangeSortTriples)
    argumentCount = UBound(RangeSortTriples) - firstArgument + 1
    If argumentCount < 3 Then Exit Function
    If argumentCount Mod 3 <> 0 Then Exit Function
    dimensionCount = argumentCount \ 3
    headerRows = dimensionCount - 1
    If dimensionCount = 1 Then headerRows = 1

    ReDim sourceRanges(1 To dimensionCount)
    ReDim sourceData(1 To dimensionCount)
    ReDim sourceWidths(1 To dimensionCount)
    ReDim sortFlags(1 To dimensionCount)
    ReDim sortExpressions(1 To dimensionCount)
    ReDim valueDictionaries(1 To dimensionCount)
    ReDim valueLists(1 To dimensionCount)
    ReDim dimensionValues(1 To dimensionCount)
    ReDim dimensionRanks(1 To dimensionCount)
    ReDim dimensionIds(1 To dimensionCount)
    ReDim dimensionSizes(1 To dimensionCount)
    ReDim sourceValues(1 To dimensionCount)
    ReDim sourceIds(1 To dimensionCount)
    If dimensionCount > 1 Then ReDim horizontalIds(2 To dimensionCount)

    For dimensionIndex = 1 To dimensionCount
        argumentIndex = firstArgument + (dimensionIndex - 1) * 3
        If Not IsObject(RangeSortTriples(argumentIndex)) Then Exit Function
        If Not TypeOf RangeSortTriples(argumentIndex) Is Range Then Exit Function
        Set sourceRanges(dimensionIndex) = RangeSortTriples(argumentIndex)
        If sourceRanges(dimensionIndex) Is Nothing Then Exit Function

        If Not SumUniqueV8SortDirection( _
            RangeSortTriples(argumentIndex + 2), sortFlags(dimensionIndex)) Then Exit Function
        If sortFlags(dimensionIndex) <> 0 Then
            If Not SumUniqueV8SortExpression( _
                RangeSortTriples(argumentIndex + 1), _
                5 + (dimensionIndex - 1) * 3, _
                sortExpressions(dimensionIndex)) Then Exit Function
        End If

        If sourceRanges(dimensionIndex).Areas.Count <> 1 Then
            SUMUNIQUE_V8 = CVErr(xlErrRef)
            Exit Function
        End If

        If sourceRanges(dimensionIndex).Cells.CountLarge > 2147483647# Then
            SUMUNIQUE_V8 = CVErr(xlErrRef)
            Exit Function
        End If

        If dimensionIndex = 1 Then
            sourceCount = CLng(sourceRanges(dimensionIndex).Cells.CountLarge)
        ElseIf sourceRanges(dimensionIndex).Cells.CountLarge <> sourceCount Then
            SUMUNIQUE_V8 = CVErr(xlErrRef)
            Exit Function
        End If
    Next dimensionIndex

    If SumRange.Areas.Count <> 1 Then
        SUMUNIQUE_V8 = CVErr(xlErrRef)
        Exit Function
    End If
    If SumRange.Cells.CountLarge <> sourceCount Then
        SUMUNIQUE_V8 = CVErr(xlErrRef)
        Exit Function
    End If

    Set gridSheet = sourceRanges(1).Worksheet
    On Error Resume Next
    Set callerRange = Application.Caller
    On Error GoTo InvalidArguments
    If Not callerRange Is Nothing Then Set gridSheet = callerRange.Worksheet
    maximumRows = gridSheet.Rows.Count
    maximumColumns = gridSheet.Columns.Count

    Set observedColumns = CreateObject("Scripting.Dictionary")
    Set totals = CreateObject("Scripting.Dictionary")
    Set outputColumns = CreateObject("Scripting.Dictionary")
    sumData = SumRange.Value2
    sumWidth = SumRange.Columns.Count

    For dimensionIndex = 1 To dimensionCount
        sourceData(dimensionIndex) = sourceRanges(dimensionIndex).Value2
        sourceWidths(dimensionIndex) = sourceRanges(dimensionIndex).Columns.Count
        Set valueDictionaries(dimensionIndex) = CreateObject("Scripting.Dictionary")
        valueDictionaries(dimensionIndex).CompareMode = vbTextCompare
        Set valueLists(dimensionIndex) = New Collection
    Next dimensionIndex

    For sourceIndex = 1 To sourceCount
        amountValue = SumUniqueV8SourceValue(sumData, sourceIndex, sumWidth)
        validRow = TryGetSumUniqueV8Amount(amountValue, numericAmount)
        If validRow Then
            For dimensionIndex = 1 To dimensionCount
                sourceValues(dimensionIndex) = SumUniqueV8SourceValue( _
                    sourceData(dimensionIndex), sourceIndex, sourceWidths(dimensionIndex))
                If Not SumUniqueV8UsableValue(sourceValues(dimensionIndex)) Then
                    validRow = False
                    Exit For
                End If
            Next dimensionIndex
        End If

        If validRow Then
            For dimensionIndex = 1 To dimensionCount
                valueKey = SumUniqueV8ValueKey(sourceValues(dimensionIndex))
                If Not valueDictionaries(dimensionIndex).Exists(valueKey) Then
                    valueId = valueLists(dimensionIndex).Count + 1
                    valueDictionaries(dimensionIndex).Add valueKey, valueId
                    valueLists(dimensionIndex).Add sourceValues(dimensionIndex)
                End If
                sourceIds(dimensionIndex) = valueDictionaries(dimensionIndex)(valueKey)
            Next dimensionIndex

            For dimensionIndex = 2 To dimensionCount
                horizontalIds(dimensionIndex) = sourceIds(dimensionIndex)
            Next dimensionIndex
            If dimensionCount > 1 Then
                columnKey = SumUniqueV8TupleKey(horizontalIds)
            Else
                columnKey = vbNullString
            End If

            If includeEmptyFlag = 0 And dimensionCount > 1 Then
                If Not observedColumns.Exists(columnKey) Then
                    observedColumns.Add columnKey, horizontalIds
                    If observedColumns.Count >= maximumColumns Then
                        SUMUNIQUE_V8 = CVErr(xlErrNum)
                        Exit Function
                    End If
                End If
            End If

            totalKey = CStr(sourceIds(1)) & "|" & columnKey
            If totals.Exists(totalKey) Then
                totals(totalKey) = CDbl(totals(totalKey)) + numericAmount
            Else
                totals.Add totalKey, numericAmount
            End If
        End If
    Next sourceIndex

    If totals.Count = 0 Then
        SUMUNIQUE_V8 = ""
        Exit Function
    End If

    If headerRows + headingRows >= maximumRows Then
        SUMUNIQUE_V8 = CVErr(xlErrNum)
        Exit Function
    End If
    If valueLists(1).Count > maximumRows - headerRows - headingRows Then
        SUMUNIQUE_V8 = CVErr(xlErrNum)
        Exit Function
    End If

    For dimensionIndex = 1 To dimensionCount
        dimensionSizes(dimensionIndex) = valueLists(dimensionIndex).Count
    Next dimensionIndex

    If includeEmptyFlag = 1 Then
        dataColumnCount = 1
        For dimensionIndex = 2 To dimensionCount
            If dimensionSizes(dimensionIndex) > (maximumColumns - 1) \ dataColumnCount Then
                SUMUNIQUE_V8 = CVErr(xlErrNum)
                Exit Function
            End If
            dataColumnCount = dataColumnCount * dimensionSizes(dimensionIndex)
        Next dimensionIndex
    Else
        dataColumnCount = observedColumns.Count
    End If

    For dimensionIndex = 1 To dimensionCount
        SumUniqueV8CollectionToArray valueLists(dimensionIndex), sortedValues
        If sortFlags(dimensionIndex) <> 0 Then
            If Not SumUniqueV8SortValues( _
                sortedValues, sortFlags(dimensionIndex), _
                sortExpressions(dimensionIndex), gridSheet) Then Exit Function
        End If
        dimensionValues(dimensionIndex) = sortedValues
        ReDim ranksById(1 To dimensionSizes(dimensionIndex))
        ReDim idsByRank(1 To dimensionSizes(dimensionIndex))

        For valueIndex = 1 To dimensionSizes(dimensionIndex)
            valueKey = SumUniqueV8ValueKey(sortedValues(valueIndex))
            valueId = valueDictionaries(dimensionIndex)(valueKey)
            ranksById(valueId) = valueIndex
            idsByRank(valueIndex) = valueId
        Next valueIndex

        dimensionRanks(dimensionIndex) = ranksById
        dimensionIds(dimensionIndex) = idsByRank
    Next dimensionIndex

    If dimensionCount = 1 Then
        ReDim result(1 To headingRows + 1 + dimensionSizes(1), 1 To 2)
        If headingRows = 1 Then result(1, 1) = headingValue
        result(headingRows + 1, 1) = "NAME"
        result(headingRows + 1, 2) = "SUM"
        For valueIndex = 1 To dimensionSizes(1)
            valueKey = SumUniqueV8ValueKey(SumUniqueV8ArrayValue( _
                dimensionValues(1), valueIndex))
            valueId = valueDictionaries(1)(valueKey)
            result(headingRows + 1 + valueIndex, 1) = SumUniqueV8ArrayValue( _
                dimensionValues(1), valueIndex)
            result(headingRows + 1 + valueIndex, 2) = totals(CStr(valueId) & "|")
        Next valueIndex
        SUMUNIQUE_V8 = result
        Exit Function
    End If

    If includeEmptyFlag = 0 Then
        observedTuples = observedColumns.Items
        For i = LBound(observedTuples) To UBound(observedTuples)
            tupleIds = observedTuples(i)
            ReDim tupleRanks(2 To dimensionCount)
            For dimensionIndex = 2 To dimensionCount
                tupleRanks(dimensionIndex) = SumUniqueV8ArrayLong( _
                    dimensionRanks(dimensionIndex), CLng(tupleIds(dimensionIndex)))
            Next dimensionIndex
            observedTuples(i) = tupleRanks
        Next i
        SumUniqueV8SortTuples observedTuples, LBound(observedTuples), UBound(observedTuples)
    Else
        ReDim strides(2 To dimensionCount)
        strides(dimensionCount) = 1
        For dimensionIndex = dimensionCount - 1 To 2 Step -1
            strides(dimensionIndex) = strides(dimensionIndex + 1) _
                * dimensionSizes(dimensionIndex + 1)
        Next dimensionIndex
    End If

    totalRows = dimensionSizes(1) + headerRows + headingRows
    totalColumns = dataColumnCount + 1
    ReDim result(1 To totalRows, 1 To totalColumns)
    For i = 1 To totalRows
        For j = 1 To totalColumns
            result(i, j) = ""
        Next j
    Next i

    If headingRows = 1 Then result(1, 1) = headingValue
    For valueIndex = 1 To dimensionSizes(1)
        outputRow = headingRows + headerRows + valueIndex
        result(outputRow, 1) = SumUniqueV8ArrayValue(dimensionValues(1), valueIndex)
    Next valueIndex

    ReDim currentRanks(2 To dimensionCount)
    ReDim previousRanks(2 To dimensionCount)
    For columnIndex = 1 To dataColumnCount
        If includeEmptyFlag = 0 Then tupleRanks = observedTuples(columnIndex - 1)
        prefixChanged = False
        For dimensionIndex = 2 To dimensionCount
            If includeEmptyFlag = 1 Then
                currentRanks(dimensionIndex) = _
                    ((columnIndex - 1) \ strides(dimensionIndex)) _
                    Mod dimensionSizes(dimensionIndex) + 1
            Else
                currentRanks(dimensionIndex) = tupleRanks(dimensionIndex)
            End If

            horizontalIds(dimensionIndex) = SumUniqueV8ArrayLong( _
                dimensionIds(dimensionIndex), currentRanks(dimensionIndex))
            If currentRanks(dimensionIndex) <> previousRanks(dimensionIndex) Then
                prefixChanged = True
            End If
            If prefixChanged Then
                result(headingRows + dimensionIndex - 1, columnIndex + 1) = _
                    SumUniqueV8ArrayValue( _
                        dimensionValues(dimensionIndex), currentRanks(dimensionIndex))
            End If
            previousRanks(dimensionIndex) = currentRanks(dimensionIndex)
        Next dimensionIndex

        outputColumns.Add SumUniqueV8TupleKey(horizontalIds), columnIndex + 1
    Next columnIndex

    For Each totalKey In totals.Keys
        separatorPosition = InStr(1, CStr(totalKey), "|", vbBinaryCompare)
        rowId = CLng(Left$(CStr(totalKey), separatorPosition - 1))
        columnKey = Mid$(CStr(totalKey), separatorPosition + 1)
        outputRow = headingRows + headerRows _
            + SumUniqueV8ArrayLong(dimensionRanks(1), rowId)
        outputColumn = outputColumns(columnKey)
        result(outputRow, outputColumn) = totals(totalKey)
    Next totalKey

    SUMUNIQUE_V8 = result
    Exit Function

InvalidArguments:
    If Err.Number = 6 Or Err.Number = 7 Then
        SUMUNIQUE_V8 = CVErr(xlErrNum)
    Else
        SUMUNIQUE_V8 = CVErr(xlErrValue)
    End If
End Function

Private Function TryGetSumUniqueV8Amount( _
    ByVal value As Variant, _
    ByRef resultAmount As Double) As Boolean

    If IsError(value) Then Exit Function
    If IsNull(value) Then Exit Function
    If IsEmpty(value) Then Exit Function
    If IsObject(value) Then Exit Function
    If IsArray(value) Then Exit Function
    If VarType(value) = vbBoolean Then Exit Function
    If Not IsNumeric(value) Then Exit Function
    resultAmount = CDbl(value)
    TryGetSumUniqueV8Amount = True
End Function

Private Function TryGetSumUniqueV8Flag( _
    ByVal flagValue As Variant, _
    ByRef resultFlag As Long) As Boolean

    Dim scalarValue As Variant
    Dim numericValue As Double

    On Error GoTo InvalidFlag
    If IsObject(flagValue) Then
        If Not TypeOf flagValue Is Range Then Exit Function
        If flagValue Is Nothing Then Exit Function
        If flagValue.Cells.CountLarge <> 1 Then Exit Function
        scalarValue = flagValue.Value2
    Else
        scalarValue = flagValue
    End If

    If IsError(scalarValue) Then Exit Function
    If IsArray(scalarValue) Then Exit Function
    If IsEmpty(scalarValue) Then Exit Function
    If IsNull(scalarValue) Then Exit Function
    If Not IsNumeric(scalarValue) Then Exit Function
    numericValue = CDbl(scalarValue)
    If numericValue <> 0 And numericValue <> 1 Then Exit Function
    resultFlag = CLng(numericValue)
    TryGetSumUniqueV8Flag = True
InvalidFlag:
End Function

Private Function SumUniqueV8SortDirection( _
    ByVal value As Variant, ByRef direction As Long) As Boolean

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
    SumUniqueV8SortDirection = True
InvalidDirection:
End Function

Private Function SumUniqueV8SortExpression( _
    ByVal argument As Variant, ByVal argumentNumber As Long, _
    ByRef expression As String) As Boolean

    Dim caller As Range
    On Error GoTo InvalidExpression
    If IsError(argument) Then
        Set caller = Application.Caller
        If caller Is Nothing Then Exit Function
        expression = SumUniqueV8CallerArgument( _
            CStr(caller.Cells(1, 1).Formula2), argumentNumber)
    ElseIf IsObject(argument) Then
        If Not TypeOf argument Is Range Then Exit Function
        If argument.Cells.CountLarge <> 1 Then Exit Function
        expression = CStr(argument.Value2)
    ElseIf IsEmpty(argument) Or IsNull(argument) Then
        expression = vbNullString
    ElseIf VarType(argument) = vbString Then
        expression = CStr(argument)
    Else
        Exit Function
    End If

    expression = Trim$(expression)
    If Len(expression) = 0 Then
        SumUniqueV8SortExpression = True
        Exit Function
    End If
    If Left$(expression, 1) = "=" Then expression = Trim$(Mid$(expression, 2))
    If UCase$(Left$(expression, 7)) = "LAMBDA(" Then
        SumUniqueV8SortExpression = True
        Exit Function
    End If
    If SumUniqueV8ValidName(expression) Then SumUniqueV8SortExpression = True
InvalidExpression:
End Function

Private Function SumUniqueV8ValidName(ByVal expression As String) As Boolean
    Dim i As Long
    Dim character As String
    If Len(expression) = 0 Then Exit Function
    If Left$(expression, 1) Like "[0-9]" Then Exit Function
    For i = 1 To Len(expression)
        character = Mid$(expression, i, 1)
        If Not (character Like "[A-Za-z0-9_]" Or character = ".") Then Exit Function
    Next i
    SumUniqueV8ValidName = True
End Function

Private Function SumUniqueV8CallerArgument( _
    ByVal formula As String, ByVal targetArgument As Long) As String

    Dim opening As Long
    Dim i As Long
    Dim depth As Long
    Dim braces As Long
    Dim brackets As Long
    Dim argumentNumber As Long
    Dim start As Long
    Dim character As String
    Dim quote As String

    opening = InStr(1, formula, "SUMUNIQUE_V8(", vbTextCompare)
    If opening = 0 Then Exit Function
    opening = opening + Len("SUMUNIQUE_V8")
    depth = 1
    argumentNumber = 1
    start = opening + 1
    For i = start To Len(formula)
        character = Mid$(formula, i, 1)
        If Len(quote) > 0 Then
            If character = quote Then
                If Mid$(formula, i + 1, 1) = quote Then
                    i = i + 1
                Else
                    quote = vbNullString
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
                        If argumentNumber = targetArgument Then _
                            SumUniqueV8CallerArgument = Trim$(Mid$(formula, start, i - start))
                        Exit Function
                    End If
                Case ","
                    If depth = 1 And braces = 0 And brackets = 0 Then
                        If argumentNumber = targetArgument Then
                            SumUniqueV8CallerArgument = Trim$(Mid$(formula, start, i - start))
                            Exit Function
                        End If
                        argumentNumber = argumentNumber + 1
                        start = i + 1
                    End If
            End Select
        End If
    Next i
End Function

Private Function SumUniqueV8SourceValue( _
    ByRef sourceData As Variant, _
    ByVal sourceIndex As Long, _
    ByVal sourceWidth As Long) As Variant

    If IsArray(sourceData) Then
        SumUniqueV8SourceValue = sourceData( _
            (sourceIndex - 1) \ sourceWidth + 1, (sourceIndex - 1) Mod sourceWidth + 1)
    Else
        SumUniqueV8SourceValue = sourceData
    End If
End Function

Private Function SumUniqueV8UsableValue(ByVal value As Variant) As Boolean
    If IsError(value) Then Exit Function
    If IsNull(value) Then Exit Function
    If IsEmpty(value) Then Exit Function
    SumUniqueV8UsableValue = (Len(Trim$(CStr(value))) > 0)
End Function

Private Function SumUniqueV8ValueKey(ByVal value As Variant) As String
    SumUniqueV8ValueKey = TypeName(value) & "|" & CStr(value)
End Function

Private Function SumUniqueV8TupleKey(ByRef ids() As Long) As String
    Dim i As Long
    Dim key As String

    For i = LBound(ids) To UBound(ids)
        If i > LBound(ids) Then key = key & "|"
        key = key & CStr(ids(i))
    Next i
    SumUniqueV8TupleKey = key
End Function

Private Function SumUniqueV8ArrayLong( _
    ByRef values As Variant, _
    ByVal index As Long) As Long

    SumUniqueV8ArrayLong = values(index)
End Function

Private Function SumUniqueV8ArrayValue( _
    ByRef values As Variant, _
    ByVal index As Long) As Variant

    SumUniqueV8ArrayValue = values(index)
End Function

Private Sub SumUniqueV8CollectionToArray( _
    ByVal source As Collection, _
    ByRef values() As Variant)

    Dim i As Long

    ReDim values(1 To source.Count)
    For i = 1 To source.Count
        values(i) = source(i)
    Next i
End Sub

Private Function SumUniqueV8SortValues( _
    ByRef values() As Variant, ByVal direction As Long, _
    ByVal expression As String, ByVal sheet As Worksheet) As Boolean

    Dim keys() As Variant
    Dim key As Variant
    Dim heldValue As Variant
    Dim heldKey As Variant
    Dim formula As String
    Dim i As Long
    Dim j As Long

    On Error GoTo InvalidSort
    ReDim keys(LBound(values) To UBound(values))
    For i = LBound(values) To UBound(values)
        If Len(expression) = 0 Then
            key = values(i)
        Else
            formula = expression & "(""" & _
                Replace(CStr(values(i)), """", """""") & """)"
            If Len(formula) > 255 Then Exit Function
            key = sheet.Evaluate(formula)
            If IsError(key) Or IsObject(key) Or IsArray(key) Then Exit Function
            If IsNull(key) Or IsEmpty(key) Then Exit Function
            If VarType(key) = vbBoolean Then Exit Function
        End If
        keys(i) = key
    Next i

    For i = LBound(values) + 1 To UBound(values)
        heldValue = values(i)
        heldKey = keys(i)
        j = i - 1
        Do While j >= LBound(values)
            If SumUniqueV8CompareKeys(keys(j), heldKey) * direction <= 0 Then Exit Do
            values(j + 1) = values(j)
            keys(j + 1) = keys(j)
            j = j - 1
        Loop
        values(j + 1) = heldValue
        keys(j + 1) = heldKey
    Next i
    SumUniqueV8SortValues = True
InvalidSort:
End Function

Private Function SumUniqueV8CompareKeys( _
    ByVal firstValue As Variant, ByVal secondValue As Variant) As Long

    If IsNumeric(firstValue) And IsNumeric(secondValue) Then
        If CDbl(firstValue) < CDbl(secondValue) Then
            SumUniqueV8CompareKeys = -1
        ElseIf CDbl(firstValue) > CDbl(secondValue) Then
            SumUniqueV8CompareKeys = 1
        End If
    Else
        SumUniqueV8CompareKeys = Sgn(StrComp( _
            CStr(firstValue), CStr(secondValue), vbTextCompare))
    End If
End Function

Private Sub SumUniqueV8SortTuples( _
    ByRef tuples As Variant, _
    ByVal first As Long, _
    ByVal last As Long)

    Dim low As Long
    Dim high As Long
    Dim pivot As Variant
    Dim temporaryTuple As Variant

    If first >= last Then Exit Sub
    low = first
    high = last
    pivot = tuples(first + (last - first) \ 2)

    Do While low <= high
        Do While SumUniqueV8CompareTuples(tuples(low), pivot) < 0
            low = low + 1
        Loop
        Do While SumUniqueV8CompareTuples(tuples(high), pivot) > 0
            high = high - 1
        Loop
        If low <= high Then
            temporaryTuple = tuples(low)
            tuples(low) = tuples(high)
            tuples(high) = temporaryTuple
            low = low + 1
            high = high - 1
        End If
    Loop

    If first < high Then SumUniqueV8SortTuples tuples, first, high
    If low < last Then SumUniqueV8SortTuples tuples, low, last
End Sub

Private Function SumUniqueV8CompareTuples( _
    ByRef first As Variant, _
    ByRef second As Variant) As Long

    Dim i As Long

    For i = LBound(first) To UBound(first)
        If first(i) < second(i) Then
            SumUniqueV8CompareTuples = -1
            Exit Function
        End If
        If first(i) > second(i) Then
            SumUniqueV8CompareTuples = 1
            Exit Function
        End If
    Next i
End Function
