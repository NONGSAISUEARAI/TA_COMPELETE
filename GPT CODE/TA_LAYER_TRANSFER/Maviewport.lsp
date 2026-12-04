;;; Layer / viewport CSV transfer loader -- AutoCAD 2025+ on Windows.
;;; Package: Maviewport.lsp alongside bin/TA_LAYER_TRANSFER_v4.dll.
;;; *MAVP-ROOT* may be supplied by an external loader when relocating.

;;; Presetting: search these folders in order; missing folders are skipped.
(setq *MAVP-SEARCH-PATHS*
  (list
    "C:/Users/tawan.t/Documents/GitHub/TA_COMPELETE"
    "D:/TA_COMPELETE"
    "C:/TA/TA_COMPELETE"
  )
)

(defun TA:FindFileInFolder_ (folder_ filename_ / found_ subfolder_)
  (if (vl-file-directory-p folder_)
    (progn
      (setq found_ (findfile (strcat folder_ "/" filename_)))
      (if (not found_)
        (foreach subfolder_ (vl-directory-files folder_ nil -1)
          (if (and (not found_) (not (member subfolder_ '("." ".."))))
            (setq found_
              (TA:FindFileInFolder_ (strcat folder_ "/" subfolder_) filename_)
            )
          )
        )
      )
    )
  )
  found_
)

(defun TA:FindFileFromPaths_ (path_list_ filename_ / found_ path_)
  (foreach path_ path_list_
    (if (and (not found_) (= (type path_) 'STR))
      (setq found_ (TA:FindFileInFolder_ path_ filename_))
    )
  )
  found_
)

(defun TA:MAVP-FindDll (folder / candidate)
  (if (and folder (= (type folder) 'STR))
    (progn
      (setq candidate (findfile (strcat folder "/bin/TA_LAYER_TRANSFER_v4.dll")))
      (if (not candidate)
        (setq candidate (findfile (strcat folder "/TA_LAYER_TRANSFER_v4.dll")))
      )
      candidate
    )
  )
)

(defun TA:MAVP-Load (/ dll loader root parent)
  (cond
    ((< (atof (getvar "ACADVER")) 25.0)
      (princ "\nRequires AutoCAD 2025 or later.")
    )
    (T
      ;; 1. An explicitly supplied package directory.
      (if (and (boundp '*MAVP-ROOT*) (TA:MAVP-FindDll *MAVP-ROOT*))
        (setq root *MAVP-ROOT* dll (TA:MAVP-FindDll root))
      )
      ;; 2. The LSP found on AutoCAD's search paths, if available.
      (if (and (not dll) (setq loader (findfile "Maviewport.lsp")))
        (setq root (vl-filename-directory loader)
              dll (TA:MAVP-FindDll root))
      )
      ;; 3. Search the preset roots (and their subfolders) for the DLL.
      (if (not dll)
        (setq dll (TA:FindFileFromPaths_ *MAVP-SEARCH-PATHS*
                                          "TA_LAYER_TRANSFER_v4.dll"))
      )
      (if (not dll)
        (setq dll (getfiled "Locate TA_LAYER_TRANSFER_v4.dll"
                           (if root (strcat root "/bin/") "") "dll" 0))
      )
      (if dll
        (progn
          (setq parent (vl-filename-directory dll))
          (if (= (strcase (vl-filename-base parent)) "BIN")
            (setq root (vl-filename-directory parent))
            (setq root parent)
          )
          (setq *MAVP-ROOT* root *MAVP-DLL* dll)
          (command "_.NETLOAD" dll)
          (princ (strcat "\nLayer transfer DLL: " dll))
          (princ "\nLayer CSV commands: MAVPEXPORT / MAVPIMPORT")
        )
        (princ "\nTA_LAYER_TRANSFER_v4.dll not found. Load cancelled.")
      )
    )
  )
  (princ)
)

(TA:MAVP-Load)
(princ)
