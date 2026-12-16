# TA Box Profile — Draft 01

AutoLISP draft for two profile families:

- aluminium hollow box (`TA_BOX_ALU_DYN`)
- square steel hollow section (`TA_BOX_STEEL_DYN`)

The native dynamic properties in Draft 01 are:

- `Visibility1`: visibility values `SECTION` and `LENGTH`
- `Distance1`: linear parameter with a stretch action

The LISP treats these as the friendly aliases `VIEW` and `LENGTH`, so users can
use `TBXV` and `TBXL` without depending on AutoCAD's generated property names.

The block data attributes are `MATERIAL`, `SECTION`, `THK`, `LENGTH`, and
`VIEW`.

## Layer structure

| Layer | Purpose |
|---|---|
| `TA-ALU` | Aluminium block references |
| `TA-STL` | Steel block references |
| `TA-ALU-SEC` | Aluminium cross-section geometry |
| `TA-ALU-LONG` | Aluminium length/elevation geometry |
| `TA-STL-SEC` | Steel cross-section geometry |
| `TA-STL-LONG` | Steel length/elevation geometry |
| `TA-BOX-ANNO` | Data attributes and annotation |

The layers are created automatically with colour and lineweight settings. The
material families use separate block definitions, so editing one definition
does not change the other material.

## Commands

1. Keep `TA_BOX_PROFILE.lsp`, `TA_BOX_ALU_DYN.dwg`, and
   `TA_BOX_STEEL_DYN.dwg` in the same folder.
2. Load `TA_BOX_PROFILE.lsp` with `APPLOAD`.
3. Run `TBX` to insert a native dynamic profile into any drawing.

The first insertion imports the correct dynamic definition from the matching
library DWG. Later insertions use the definition already present in the current
drawing.

Other commands:

- `TBXL` changes the dynamic length and synchronises the `LENGTH` attribute.
- `TBXV` toggles `SECTION`/`LENGTH` and synchronises the `VIEW` attribute.
- `TBXINFO` prints the actual dynamic-property names and values.

`TBXBUILD` remains as a developer command for rebuilding static source geometry.
The supplied library DWGs already contain the native Visibility and Stretch
authoring data, so normal users do not need Block Editor or a DLL.

