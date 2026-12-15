;;; TA_LAYER_PRESETS.lsp
;;; Shared layer settings for the reworked filter/layer generator.
;;; Data only: loading this file does not modify the drawing.
;;;
;;; Each row: (suffix color linetype vp-color vp-linetype)
;;; Color: ACI integer or RGB list, e.g. '(255 128 0).
;;; NIL / omitted property: leave the existing value unchanged.
;;; VP properties target the active layout viewport.
;;; Outside a layout viewport, VP settings are skipped; run again inside
;;; the target viewport to apply them.
;;; Lineweight is deliberately excluded.
;;;
;;; Use with TA_GENERATE_FILTER_LIST.lsp. The original generator does not
;;; implement these extra columns.

(setq TA:layer-settings-preset
  (list
    ;     Suffix           ACI   Linetype        VP ACI  VP Linetype
    (list "CUT_COLOR_1"     1     "Continuous"   1       "Continuous")
    (list "CUT_COLOR_2"     2     "Continuous"   2       "Continuous")
    (list "CUT_COLOR_3"     3     "Continuous"   3       "Continuous")
    (list "CUT_COLOR_4"     4     "Continuous"   4       "Continuous")
    (list "CUT_COLOR_5"     5     "Continuous"   5       "Continuous")
    (list "CUT_COLOR_6"     6     "Continuous"   6       "Continuous")
    (list "CUT_COLOR_7"     7     "Continuous"   7       "Continuous")
    (list "CUT_COLOR_8"     8     "Continuous"   8       "Continuous")
    (list "CUT_COLOR_9"     9     "Continuous"   9       "Continuous")
    (list "CUT_COLOR_251"   251   "Continuous"   251     "Continuous")

    (list "MAIN_COLOR_1"    1     "Continuous"   1       "Continuous")
    (list "MAIN_COLOR_2"    2     "Continuous"   2       "Continuous")
    (list "MAIN_COLOR_3"    3     "Continuous"   nil     nil)
    (list "MAIN_COLOR_4"    4     "Continuous"   nil     nil)
    (list "MAIN_COLOR_5"    5     "Continuous"   nil     nil)
    (list "MAIN_COLOR_6"    6     "Continuous"   nil     nil)
    (list "MAIN_COLOR_7"    7     "Continuous"   nil     nil)
    (list "MAIN_COLOR_8"    8     "Continuous"   nil     nil)
    (list "MAIN_COLOR_9"    9     "Continuous"   nil     nil)
    (list "MAIN_COLOR_251"  251   "Continuous"   nil     nil)

    (list "SUB_COLOR_1"     1     "Continuous"   nil     nil)
    (list "SUB_COLOR_2"     2     "Continuous"   nil     nil)
    (list "SUB_COLOR_3"     3     "Continuous"   nil     nil)
    (list "SUB_COLOR_4"     4     "Continuous"   nil     nil)
    (list "SUB_COLOR_5"     5     "Continuous"   nil     nil)
    (list "SUB_COLOR_6"     6     "Continuous"   nil     nil)
    (list "SUB_COLOR_7"     7     "Continuous"   nil     nil)
    (list "SUB_COLOR_8"     8     "Continuous"   nil     nil)
    (list "SUB_COLOR_9"     9     "Continuous"   nil     nil)
    (list "SUB_COLOR_251"   251   "Continuous"   nil     nil)

    (list "HATCH_"         251   "Continuous"   nil     nil)
    (list "WIPEOUT_"       250   "Continuous"   nil     nil)
    (list "HIDDEN_"        251   "HIDDEN"       251     "HIDDEN")
    (list "SYMBOL_"        251   "Continuous"   nil     nil)
    (list "DEF_SUB"        250   "Continuous"   nil     nil)
    (list "TEXT"           3     "Continuous"   3       "Continuous")
  )
)

;;; RGB example: replace a row above with:
;;; (list "MAIN_COLOR_1" '(255 0 0) "Continuous" '(200 100 100) "Continuous")
;;;
;;; Usage after loading this preset and the reworked generator:
;;; (TA:generate_filter_list
;;;   "(PPLINE-FAMELINE)"
;;;   "(000 - PART-SYMBOL)"
;;;   '("(SECTION-SYM)" "(SLOPE-SYM)" "(DIMS)")
;;;   TA:layer-settings-preset
;;;   T ; skip existing layers; use nil to update them
;;; )

(princ)
