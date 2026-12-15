---
name: autolisp-layer-filter-tree
description: Read AutoCAD Layer Filter groups with standalone AutoLISP, return a nested NAME/LAYERS/CHILDREN list, find a Layer's family and ancestry, and list HATCH Layer names from sibling groups. Use for the pure AutoLISP tree and lookup functions; creating or modifying Hatch entities is outside this skill.
---

# AutoLISP Layer Filter Tree

Maintain two standalone, read-only functions: `TA:GetLayerFilterTree` and `TA:FindLayerFamily`. The user requested code directly in chat, without a DLL and separate from TAHB/MAH. Continue that format unless the user requests file edits or integration. This skill does not authorize changes to the Hatch project.

## Output and coding conventions

- Use one public `defun` for each requested function. Local recursive lambdas called through `apply` are acceptable; avoid requiring separate global helper functions.
- Write each `setq` assignment separately; do not assign multiple variables in a single `setq`.
- Use symbol-key association lists, not the string-key format used by the managed Hatch project.
- Preserve actual names read from the DWG, including parentheses, underscores and color numbers such as `251`. Backslashes before underscores in pasted Markdown are formatting escapes, not automatically part of the actual Layer name.
- Distinguish Filter folders from their Layer members: `CHILDREN` holds nested Filter nodes; `LAYERS` holds actual Layer names. A node with `(CHILDREN)` may still contain many Layers.
- Do not infer family membership by matching name prefixes when the actual Filter Tree is available. If the DWG has no saved Filter groups, return `nil`; grouping by Layer-name conventions is a separate feature requiring an explicit rule.

## Reading the Tree

Public call:

```lisp
(setq filtertree
  (TA:GetLayerFilterTree)
)
```

Return a list of root nodes. Each node has exactly these three fields in this order:

```lisp
((NAME . "Filter folder name")
 (LAYERS "Layer A" "Layer B")
 (CHILDREN
   ((NAME . "Child folder")
    (LAYERS "Layer A")
    (CHILDREN))))
```

Read the saved `ACLYDICTIONARY` under the Layer Table extension dictionary. The demonstrated reader finds the Layer Table through Layer `0`'s owner reference, then the `{ACAD_XDICTIONARY` marker and its `360` reference. Use `dictsearch` for `ACLYDICTIONARY`.

For each Filter record, read its name from DXF `300`. Read explicit member references from `330` entries after that name record; accept a reference only if `entget` identifies it as `LAYER`, and obtain the Layer name from DXF `2`. Owner references must not become members.

Read child dictionaries through the saved record's `360` references, supporting both direct dictionary and holder-to-dictionary forms. Snapshot the current dictionary's `350` entries before recursion; recursive `dictnext` calls would disturb the parent's iterator. Track visited dictionaries per recursion path to stop cycles, and reset node-local fields before reading the next sibling.

Return sorted, deduplicated member names. Catch read failures with `vl-catch-all-apply` and return `nil` with a readable error. Do not load or call a managed API.

This reader handles explicit Group Filter members. Do not claim it evaluates arbitrary Property Filter expressions. Any support for expression-based membership must be added and verified separately.

## Finding a Layer's family

Public call:

```lisp
(setq layer-family
  (TA:FindLayerFamily
    "(FL-OBJECT)_(DOOR_FRAME)_CUT_COLOR_4"
    filtertree
  )
)
```

Search recursively and compare Layer names without case sensitivity. Search children first: if descendants match within a branch, return those deepest matches instead of duplicating every matching ancestor. If different branches contain the Layer, return every matching branch; do not silently take the first.

Return a list of records, each with exactly seven fields in the following order:

| Index | Key | Value |
|---|---|---|
| 0 | `LAYER` | Actual matching Layer name |
| 1 | `FILTER` | Name of the deepest matching Filter folder |
| 2 | `PARENT` | Immediate parent Filter name, or `nil` at root |
| 3 | `PATH` | Full sequence of ancestor names followed by the matching folder |
| 4 | `LAYERS` | All actual Layer members of the matching folder |
| 5 | `CHILDREN` | Complete child-folder subtrees from that node |
| 6 | `SIBLING-HATCH-LAYERS` | Deduplicated HATCH Layer names from sibling subtrees |

In AutoLISP, `(last parent-path)` returns the last element. Use it directly for `PARENT`; do not use `(car (last parent-path))` on a list of strings.

## Looking up HATCH Layer names in sibling groups

At the matching node, the other nodes in the same `nodes` list are its immediate siblings. Exclude the matching node itself and recursively inspect every sibling's `LAYERS` and `CHILDREN`. Collect actual Layer names matching `*HATCH*`, case-insensitively; the sibling Folder's own name need not contain HATCH.

Restrict this search to siblings under the immediate `PARENT`. Do not search unrelated roots or broad ancestors. If there is no parent, return an empty sibling-HATCH list. Deduplicate names without case sensitivity and sort the returned names. Keep the field as `(SIBLING-HATCH-LAYERS)` if none are found.

This field is a data key, not a Layer-name prefix. It contains names only; the pure Tree has no locked/frozen/dependent status, so do not claim these candidates are necessarily writable.

Demonstrated hierarchy:

```text
(PPLINE-FAMELINE)
  (FL-OBJECT)
    (FL-OBJECT)_(DOOR_FRAME)
      (FL-OBJECT)_(DOOR_FRAME)_CUT_COLOR_1
        Layer: (FL-OBJECT)_(DOOR_FRAME)_CUT_COLOR_4
        ...other actual CUT Layer members...
      (FL-OBJECT)_(DOOR_FRAME)_HATCH_
        Layer: (FL-OBJECT)_(DOOR_FRAME)_HATCH_
```

The CUT folder and HATCH folder are siblings. The source Layer can be COLOR_4 even though its containing Folder is named CUT_COLOR_1. Preserve membership as stored; do not assume a Folder contains only the identically named Layer.

## Accessing the result

Use association keys when order should not matter:

```lisp
(setq hatch-layers
  (cdr (assoc 'SIBLING-HATCH-LAYERS (car layer-family)))
)

(setq hatch-layer
  (cadr (assoc 'SIBLING-HATCH-LAYERS (car layer-family)))
)
```

The user's requested positional access is also valid with the seven-field schema:

```lisp
(nth 6 (car layer-family))        ; key plus all matching HATCH Layer names
(cadr (nth 6 (car layer-family))) ; first HATCH Layer name, or nil
```

The outer result is a list of matching records, hence `car` selects the first record. Do not confuse that with selecting a Layer inside the record. Prefer returning all candidates rather than choosing one without instructions.

## Verification when changing executable code

Check nested groups with multiple Layer members, a source Layer whose name differs from its Folder, repeated ancestor membership, matches in multiple branches, case differences, empty children, no matching Layer, and no saved Filter Tree. For sibling lookup, check duplicate HATCH names, nested sibling groups, no HATCH match and no parent. Validate the returned member names against the user's real Tree output. Keep pure-data lookup tests independent of creating Hatch entities.
