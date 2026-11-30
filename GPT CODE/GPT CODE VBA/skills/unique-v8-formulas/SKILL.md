---
name: unique-v8-formulas
description: Build or correct Excel formulas using the local COUNTUNIQUE_V8 and SUMUNIQUE_V8 VBA functions, including one-range summaries and per-range LAMBDA sort keys. Use for these two functions; not for Excel's built-in COUNT, SUM, or UNIQUE.
---

# COUNTUNIQUE_V8 / SUMUNIQUE_V8 formulas

Use the implementations in [A_FUNC_CountUnique_V8.bas](../../A_FUNC_CountUnique_V8.bas) and [A_FUNC_SumUnique_V8.bas](../../A_FUNC_SumUnique_V8.bas) as the source of truth. Give a directly usable formula for the user's ranges and requested sort direction. Keep it on one line when the user asks for a copyable formula; use multiline formatting when they ask to inspect argument positions.

## Argument order

```excel
=COUNTUNIQUE_V8(Heading,IncludeEmpty,Range1,SortKey1,SortOrder1,Range2,SortKey2,SortOrder2,...)
=SUMUNIQUE_V8(Heading,IncludeEmpty,SumRange,Range1,SortKey1,SortOrder1,Range2,SortKey2,SortOrder2,...)
```

Every grouping range has exactly three positions: `Range, SortKey, SortOrder`. There must be at least one grouping range. `SumRange` belongs only to `SUMUNIQUE_V8` and has no sorting arguments. All ranges must have the same cell count.

| Argument | Meaning |
| --- | --- |
| `Heading` | Title text; `""` omits the title row. |
| `IncludeEmpty` | `1` includes every horizontal header combination; `0` keeps only observed combinations. It has no effect with one grouping range. |
| `Range1` | Vertical row groups. With one grouping range, the output is `NAME | QTY` for COUNT and `NAME | SUM` for SUM. |
| `Range2` onward | Horizontal header levels. Each has its own sort key and order. |
| `SortKey` | Leave empty with `,,` to sort by the range value. Use `LAMBDA(x,...)` to derive a key from each distinct value in that range. |
| `SortOrder` | `0` source order, `1` ascending, `-1` descending. `0` ignores `SortKey`. |

## Examples

Count distinct names in `G` and sort by the number after `x` in names such as `AL.2.0mm.thk.Sheet \P200x860mm.`:

```excel
=COUNTUNIQUE_V8("SSS",1,G3:G29,LAMBDA(x,--TEXTBEFORE(TEXTAFTER(x,"x"),"mm.")),1)
```

Sum amounts in `F` by distinct names in `G`, using the same numeric sort key:

```excel
=SUMUNIQUE_V8("SSS",1,F3:F29,G3:G29,LAMBDA(x,--TEXTBEFORE(TEXTAFTER(x,"x"),"mm.")),1)
```

To sort by the group value itself, leave the `SortKey` position empty. Do not omit its comma:

```excel
=COUNTUNIQUE_V8("SSS",1,G3:G29,,1)
=SUMUNIQUE_V8("SSS",1,F3:F29,G3:G29,,-1)
```

For multiple grouping ranges, repeat the full triple. Example: sort `AH` by its own value ascending and `Q` by a numeric suffix descending:

```excel
=SUMUNIQUE_V8("SS",1,AI37:AI64,AH37:AH64,,1,Q37:Q64,LAMBDA(x,--TEXTAFTER(x,"_")),-1)
```

## Checks that affect the formula

- For the example text, `LAMBDA(x,--TEXTBEFORE(TEXTAFTER(x,"x"),"mm."))` returns numeric `860`. To check extraction alone, use `=--TEXTBEFORE(TEXTAFTER("AL.2.0mm.thk.Sheet \P200x860mm.","x"),"mm.")`.
- A LAMBDA receives the distinct value from its **own preceding Range**, not the full output row. Use a self-contained LAMBDA or a defined workbook LAMBDA name; it cannot use variables local to an enclosing `LET` during the VBA evaluation.
- With a native LAMBDA, keep one V8 call per worksheet formula so the function can recover the LAMBDA expression from `Formula2`. The evaluated expression, including the quoted group value, must fit Excel `Worksheet.Evaluate`'s 255-character limit.
- Blank or error group values are skipped. SUM also skips blank, error, Boolean, and nonnumeric amounts; numeric text, zero, and negative amounts are valid.
- If a user asks only to discuss a design change, explain the current behavior without editing the VBA files.
