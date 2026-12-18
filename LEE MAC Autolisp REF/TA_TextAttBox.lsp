;; Preset: Tags map to TEXT/MTEXT, top-to-bottom then left-to-right per line.
;; Polyline objects are frames and do not consume a Tag.
;; Reuse when total TEXT/MTEXT count matches editable ATT count; otherwise NAME_1, NAME_2, ...
(setq ta:text-attbox-block-name "TA_ATTBOX")
(setq ta:text-attbox-tags
    '("HEADER_NO_VAL" "HEADER_PART_CODE" "HEADER_COUNT"
      "VAL_NO" "VAL_PART_CODE" "VAL_COUNT"))
;; nil = half the median text height; positive number = line tolerance in UCS units.
(setq ta:text-attbox-line-tolerance nil)
;; 1 = replace selected originals; 0 = keep originals and create the block over them.
(setq ta:text-attbox-replace 1)

(defun ta:text-attbox-load (/ dll source saved)
    (cond
        ((member (type TA-TEXT-ATTBOX-PREPARE-V3) '(SUBR USUBR EXRXSUBR)) T)
        (T
            (setq source (findfile "TA_TextAttBox.lsp") saved (getenv "TA_TEXT_ATTBOX_V3_DLL"))
            (cond
                ((setq dll (findfile "TextSelectionAttributeBoxV3.dll")))
                ((and source (setq dll (findfile (strcat (vl-filename-directory source) "/TextSelectionAttributeBoxV3.dll")))))
                ((and saved (setq dll (findfile saved))))
                ((and (getenv "USERPROFILE") (setq dll (findfile (strcat (getenv "USERPROFILE")
                    "/Documents/GitHub/TA_COMPELETE/LEE MAC Autolisp REF/TextSelectionAttributeBoxV3.dll")))))
                ((setq dll (getfiled "Locate TextSelectionAttributeBoxV3.dll" "TextSelectionAttributeBoxV3.dll" "dll" 0)))
            )
            (if dll
                (progn
                    (vl-catch-all-apply 'vl-cmdf (list "_.NETLOAD" dll))
                    (if (member (type TA-TEXT-ATTBOX-PREPARE-V3) '(SUBR USUBR EXRXSUBR))
                        (progn (setenv "TA_TEXT_ATTBOX_V3_DLL" dll) T)
                        (progn (princ "\nCannot load TextSelectionAttributeBoxV3.dll (AutoCAD 2026).") nil)))
            )
        )
    )
)

(defun c:TA:text-attbox (/ *error* selection tags tag tolerance)
    (defun *error* (message)
        (if (and message (not (wcmatch (strcase message) "*CANCEL*,*QUIT*,*EXIT*")))
            (princ (strcat "\nText ATT box: " message)))
        (princ)
    )
    ;; Capture PICKFIRST before NETLOAD or another command can clear it.
    (setq selection (ssget "_I" '((0 . "TEXT,MTEXT,LWPOLYLINE,POLYLINE"))))
    (cond
        ((not selection) (princ "\nPreselect TEXT / MTEXT and Polyline frames, then run TA:text-attbox."))
        ((ta:text-attbox-load)
            (foreach tag ta:text-attbox-tags
                (if (/= 'STR (type tag)) (progn (princ "\nTag preset must contain strings.") (exit)))
                (setq tags (if tags (strcat tags "\n" tag) tag)))
            (setq tolerance (if ta:text-attbox-line-tolerance ta:text-attbox-line-tolerance 0.0))
            (if (= 1 (TA-TEXT-ATTBOX-PREPARE-V3 selection (if tags tags "") tolerance ta:text-attbox-replace ta:text-attbox-block-name))
                (command "TA:text-attbox-core-v3"))
        )
    )
    (princ)
)
(princ "\nTA:text-attbox - preselected TEXT/MTEXT + Polyline -> Attribute block.")
(princ)
