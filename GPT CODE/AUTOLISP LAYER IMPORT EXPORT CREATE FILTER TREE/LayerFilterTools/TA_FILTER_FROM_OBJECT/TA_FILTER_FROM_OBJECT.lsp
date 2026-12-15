;;; TA_FILTER_FROM_OBJECT.lsp
;;; Pick a nested object, read its layer, and select its matching Layer Filter
;;; folder in AutoCAD's Layer Properties Manager. The companion .NET DLL does
;;; the LayerFilterTree.Current update; this LISP supplies the nentsel pick.
;;;
;;; Commands: TAHF (or TAFILTERFROMOBJECT), TAFILTERLAYERS
;;; (TA-FFO:current-filter-layers) returns a Lisp list of direct member names.
;;; TAFILTERLAYERS also stores that list in TA-FFO:last-filter-layers.

(vl-load-com)

;;; DLL search roots. Edit/add folders for this machine, then APPLOAD again.
;;; Each list item is searched recursively before the next item is tried.
;;; Keep this list specific to the package to avoid scanning unrelated files.
(setq *TA-FFO-SEARCH-ROOTS*
  '("C:/TA/TA_COMPELETE/GPT CODE/AUTOLISP LAYER IMPORT EXPORT CREATE FILTER TREE/LayerFilterTools/TA_FILTER_FROM_OBJECT")
)
(setq *TA-FFO-DLL-NAME* "TA_FILTER_FROM_OBJECT.dll")

(defun TA-FFO:non-empty-string-p (value)
  (and (= (type value) 'STR) (/= value ""))
)

(defun TA-FFO:net-api-ready-p ()
  (and (getcname "TAFILTERFROMOBJECTNET")
       (getcname "TAFILTERLAYERSNET")
       (not (vl-catch-all-error-p
              (vl-catch-all-apply 'TA_GET_CURRENT_FILTER_LAYERS nil))))
)

;;; Shared List-based finder pattern from TA_HATCH_FROM_BOUNDARY.lsp.
(defun TA:FindFileInFolder_ (folder_ filename_ / found_ subfolder_)
  (if (and (= (type folder_) 'STR) (= (type filename_) 'STR)
           (vl-file-directory-p folder_))
    (progn
      (setq folder_ (vl-string-right-trim "\\/" folder_)
            found_ (findfile (strcat folder_ "/" filename_)))
      (if (not found_)
        (foreach subfolder_ (vl-directory-files folder_ nil -1)
          (if (and (not found_) (not (member subfolder_ '("." ".."))))
            (setq found_ (TA:FindFileInFolder_ (strcat folder_ "/" subfolder_) filename_)))))
    )
  )
  found_
)

(defun TA:FindFileFromPaths_ (path_list_ filename_ / found_ path_)
  (if (and (listp path_list_) (= (type filename_) 'STR))
    (foreach path_ path_list_
      (if (and (not found_) (= (type path_) 'STR))
        (setq found_ (TA:FindFileInFolder_ path_ filename_)))))
  found_
)

(defun TA-FFO:dll-path-in-root (root)
  (TA:FindFileFromPaths_ (list root) *TA-FFO-DLL-NAME*)
)

(defun TA-FFO:remember-dll-path (path)
  ;; Save only after NETLOAD has exposed the required commands.
  (setq *TA-FFO-ROOT* (vl-filename-directory path)
        TA-FFO:last-dll-path path
        TA-FFO:last-load-error nil)
  (setenv "TA_FFO_DLL_PATH" path)
  (setenv "TA_FFO_ROOT" *TA-FFO-ROOT*)
  path
)

(defun TA-FFO:try-load-dll (path / actual key result)
  (if (and (TA-FFO:non-empty-string-p path) (setq actual (findfile path)))
    (progn
      (setq key (strcase (vl-string-translate "\\" "/" actual)))
      (if (not (member key TA-FFO:tried-paths))
        (progn
          (setq TA-FFO:tried-paths (cons key TA-FFO:tried-paths)
                result (vl-catch-all-apply 'vl-cmdf (list "_.NETLOAD" actual)))
          (if (and (not (vl-catch-all-error-p result)) (TA-FFO:net-api-ready-p))
            (progn (TA-FFO:remember-dll-path actual) T)
            (progn
              (setq TA-FFO:last-load-error
                (strcat actual " | "
                  (if (vl-catch-all-error-p result)
                    (vl-catch-all-error-message result)
                    "NETLOAD did not expose the required commands. Check DLL compatibility or restart AutoCAD if an older DLL is loaded.")))
              nil
            )
          )
        )
      )
    )
  )
)

(defun TA-FFO:try-root (root / path)
  (if (setq path (TA-FFO:dll-path-in-root root)) (TA-FFO:try-load-dll path))
)

(defun TA-FFO:find-dll-from-list (path-list / root path loaded-path)
  ;; Check one root at a time, so a failed NETLOAD/API check can continue
  ;; with the next root instead of returning the first unusable DLL.
  (if (listp path-list)
    (foreach root path-list
      (if (not loaded-path)
        (progn
          (setq path (TA:FindFileFromPaths_ (list root) *TA-FFO-DLL-NAME*))
          (if (and path (TA-FFO:try-load-dll path)) (setq loaded-path path))))))
  loaded-path
)

(defun TA-FFO:ensure-net (/ loaded here saved extension path)
  (setq TA-FFO:last-load-error nil TA-FFO:tried-paths nil)
  (cond
    ((TA-FFO:net-api-ready-p) T)
    (T
      ;; The configured List takes priority, matching the Hatch loader.
      (setq path (TA-FFO:find-dll-from-list *TA-FFO-SEARCH-ROOTS*)
            loaded (TA-FFO:non-empty-string-p path))

      ;; A moved or deleted saved DLL must not stop the other fallbacks.
      (setq saved (getenv "TA_FFO_DLL_PATH"))
      (if (and (not loaded) (TA-FFO:non-empty-string-p saved)
               (setq extension (vl-filename-extension saved))
               (= (strcase (strcat (vl-filename-base saved) extension))
                  (strcase *TA-FFO-DLL-NAME*)))
        (setq loaded (TA-FFO:try-load-dll saved)))
      (if (and (not loaded) (setq here (findfile "TA_FILTER_FROM_OBJECT.lsp")))
        (setq loaded (TA-FFO:try-root (vl-filename-directory here))))
      (if (and (not loaded) (boundp '*TA-FFO-ROOT*))
        (setq loaded (TA-FFO:try-root *TA-FFO-ROOT*)))
      (if (not loaded) (setq loaded (TA-FFO:try-root (getenv "TA_FFO_ROOT"))))
      (if (not loaded) (setq loaded (TA-FFO:try-load-dll (findfile *TA-FFO-DLL-NAME*))))

      ;; Ask only after automatic lookup has exhausted its candidates.
      (if (not loaded)
        (progn
          (setq path (getfiled (strcat "Select " *TA-FFO-DLL-NAME*)
                              *TA-FFO-DLL-NAME* "dll" 0))
          (if path (setq loaded (TA-FFO:try-load-dll path)))))
      (if (not loaded)
        (if TA-FFO:last-load-error
          (princ (strcat "\nTAHF: " TA-FFO:last-load-error))
          (princ "\nTAHF: DLL not found. Check *TA-FFO-SEARCH-ROOTS* or select TA_FILTER_FROM_OBJECT.dll.")))
      loaded
    )
  )
)

(defun TA-FFO:picked-layer (pick / data layer parent candidate)
  (setq data (entget (car pick)))
  (setq layer (cdr (assoc 8 data)))
  ;; A nested entity on Layer 0 inherits the first non-zero INSERT layer.
  ;; nentsel returns container INSERTs from the innermost to the outermost.
  (if (and layer (= (strcase layer) "0") (cadddr pick))
    (foreach parent (cadddr pick)
      (if (= (strcase layer) "0")
        (progn
          (setq candidate (cdr (assoc 8 (entget parent))))
          (if (and candidate (/= (strcase candidate) "0"))
            (setq layer candidate)
          )
        )
      )
    )
  )
  layer
)

(defun c:TAFILTERFROMOBJECT (/ pick data raw layer)
  (if (setq pick (nentsel "\nPick object to find its Layer Filter folder: "))
    (progn
      (setq data (entget (car pick))
            raw (cdr (assoc 8 data))
            layer (TA-FFO:picked-layer pick))
      (if layer
        (progn
          (princ (strcat "\nObject layer: " raw))
          (if (/= (strcase raw) (strcase layer))
            (princ (strcat "\nInherited block layer: " layer))
          )
          (if (TA-FFO:ensure-net)
            (vl-cmdf "TAFILTERFROMOBJECTNET" layer)
            (princ "\nTAHF: .NET command unavailable. Load TA_FILTER_FROM_OBJECT.dll from a trusted location.")
          )
        )
        (princ "\nTAHF: the picked entity has no readable layer.")
      )
    )
  )
  (princ)
)

(defun c:TAHF ()
  (c:TAFILTERFROMOBJECT)
)

(defun TA-FFO:current-filter-layers ()
  (if (and (TA-FFO:ensure-net)
           (getcname "TAFILTERLAYERSNET"))
    (TA_GET_CURRENT_FILTER_LAYERS)
  )
)

(defun c:TAFILTERLAYERS ()
  (if (and (TA-FFO:ensure-net)
           (getcname "TAFILTERLAYERSNET"))
    (progn
      (setq TA-FFO:last-filter-layers
        (TA_GET_CURRENT_FILTER_LAYERS))
      (vl-cmdf "TAFILTERLAYERSNET")
    )
    (princ "\nTAHF: updated .NET command unavailable. Restart AutoCAD, then load the new TA_FILTER_FROM_OBJECT.dll.")
  )
  (princ)
)

(princ "\nTA_FILTER_FROM_OBJECT loaded. TAHF picks an object; TAFILTERLAYERS lists the current Group Filter's layers.")
(princ)
