;; Convert a point from the Model Coordinate System of a nested block
;; to the World Coordinate System using the 4x3 matrix from NENTSEL.
(defun _selins:mcs->wcs (pt matrix / x y z)
  (setq x (car pt)
        y (cadr pt)
        z (if (caddr pt) (caddr pt) 0.0)
  )
  (list
    (+ (* x (car   (nth 0 matrix)))
       (* y (car   (nth 1 matrix)))
       (* z (car   (nth 2 matrix)))
       (car        (nth 3 matrix))
    )
    (+ (* x (cadr  (nth 0 matrix)))
       (* y (cadr  (nth 1 matrix)))
       (* z (cadr  (nth 2 matrix)))
       (cadr       (nth 3 matrix))
    )
    (+ (* x (caddr (nth 0 matrix)))
       (* y (caddr (nth 1 matrix)))
       (* z (caddr (nth 2 matrix)))
       (caddr      (nth 3 matrix))
    )
  )
)

;; Convert one DXF group 10 vertex to the current UCS.
(defun _selins:vertex->ucs (dxf10 ename entdata matrix / rawpt elevation mcspt wcspt)
  ;; LWPOLYLINE stores elevation separately in DXF group 38.
  (setq elevation
    (if (assoc 38 entdata)
      (cdr (assoc 38 entdata))
      0.0
    )
  )
  (setq rawpt
    (list
      (car  (cdr dxf10))
      (cadr (cdr dxf10))
      (if (caddr (cdr dxf10))
        (caddr (cdr dxf10))
        elevation
      )
    )
  )

  ;; Entity OCS -> block definition coordinates (MCS).
  (setq mcspt (trans rawpt ename 0))

  ;; Include insertion point, rotation and scale of every containing block.
  (setq wcspt
    (if matrix
      (_selins:mcs->wcs mcspt matrix)
      mcspt
    )
  )

  ;; SSGET "CP" uses points expressed in the current UCS.
  (trans wcspt 0 1)
)

(defun c:temp1
  (/ pl_select_
     pl_ename_
     pl_entget_
     pl_matrix_
     pl_entget_list_vtx_pt_
     ss_pre_filter_set_xx_
     old_osmode_
     err_
   )
  (vl-load-com)

  (if (setq pl_select_ (nentsel "\nSpecify Object: "))
    (progn
      ;; NENTSEL result: entity, pick point, MCS->WCS matrix, block path.
      (setq pl_ename_  (car pl_select_)
            pl_matrix_ (caddr pl_select_)
            pl_entget_ (entget pl_ename_)
      )

      (setq pl_entget_list_vtx_pt_
        (mapcar
          '(lambda (dxf10)
            (_selins:vertex->ucs
              dxf10
              pl_ename_
              pl_entget_
              pl_matrix_
            )
          )
          (vl-remove-if-not
            '(lambda (item) (= 10 (car item)))
            pl_entget_
          )
        )
      )

      (if (< (length pl_entget_list_vtx_pt_) 3)
        (prompt "\nSelected object does not contain enough vertices for Crossing Polygon.")
        (progn
          (setq old_osmode_ (getvar "OSMODE"))
          (setvar "OSMODE" 0)

          ;; Catch errors so the original OSMODE is always restored.
          (setq err_
            (vl-catch-all-apply
              '(lambda ()
                ;; Use the current implied selection when it contains INSERTs.
                (if
                  (not
                    (setq ss_pre_filter_set_xx_
                      (ssget "_I" '((0 . "INSERT")))
                    )
                  )
                  ;; Otherwise select objects inside/crossing the transformed polygon.
                  (setq ss_pre_filter_set_xx_
                    (ssget
                      "_CP"
                      pl_entget_list_vtx_pt_
                      '((0 . "LWPOLYLINE,CIRCLE,INSERT"))
                    )
                  )
                )

                (if ss_pre_filter_set_xx_
                  (progn
                    (command "_.PSELECT" ss_pre_filter_set_xx_ "")
                    (sslength ss_pre_filter_set_xx_)
                  )
                  0
                )
              )
            )
          )

          (setvar "OSMODE" old_osmode_)

          (if (vl-catch-all-error-p err_)
            (prompt
              (strcat "\nError: " (vl-catch-all-error-message err_))
            )
            (prompt
              (strcat "\nSelected objects: " (itoa err_))
            )
          )
        )
      )
    )
    (prompt "\nNothing selected.")
  )
  (princ)
)

(princ "\nSELINS v2 loaded. Run TEMP1 to start.")
(princ)
