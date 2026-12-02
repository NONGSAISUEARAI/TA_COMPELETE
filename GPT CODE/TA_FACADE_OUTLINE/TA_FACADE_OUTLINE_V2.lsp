;;; TA_FACADE_OUTLINE V2 - ordered polyline vertices inside a block.
;;; Load this file; it loads TA_FACADE_OUTLINE.lsp in the same folder.
;;; Commands: FOVERTEX (read only), FOVSTAMP (one attribute block per edge).
;;; Source TA_FACADE_OUTLINE.lsp is not modified.
;;; Output: *TFO:V2:LastVertices* = ((handle ((x y z) ...)) ...).
;;; Each closed, straight LWPOLYLINE is clockwise, starting at the lower-left corner.

(vl-load-com)
(setq tfo-v2-base_
  "C:/Users/tawan.t/Documents/GitHub/TA_COMPELETE/GPT CODE/TA_FACADE_OUTLINE/TA_FACADE_OUTLINE.lsp"
)
(if (findfile tfo-v2-base_)
  (load tfo-v2-base_)
  (princ (strcat "\nBase LISP not found: " tfo-v2-base_))
)

(defun TFO:V2:SignedArea (points_ / first_ previous_ point_ twice_)
  (setq first_ (car points_)
        previous_ first_
        twice_ 0.0)
  (foreach point_ (cdr points_)
    (setq twice_
      (+ twice_
        (- (* (car previous_) (cadr point_))
           (* (car point_) (cadr previous_)))))
    (setq previous_ point_))
  (/ (+ twice_
        (- (* (car previous_) (cadr first_))
           (* (car first_) (cadr previous_)))) 2.0)
)

(defun TFO:V2:StartIndex
  (points_ / point_ index_ best_index_ best_ best_score_
             min_x_ max_x_ min_y_ max_y_ span_x_ span_y_ dx_ dy_ score_)
  ;Compare both axes against the lower-left bounding-box corner.
  ;Normalising by the outline size prevents a tiny Y difference on the
  ;right from beating the true lower-left vertex.
  (setq min_x_ (car (car points_))
        max_x_ min_x_
        min_y_ (cadr (car points_))
        max_y_ min_y_)
  (foreach point_ points_
    (setq min_x_ (min min_x_ (car point_))
          max_x_ (max max_x_ (car point_))
          min_y_ (min min_y_ (cadr point_))
          max_y_ (max max_y_ (cadr point_))))
  (setq span_x_ (max (- max_x_ min_x_) 1.0e-8)
        span_y_ (max (- max_y_ min_y_) 1.0e-8)
        index_ 0
        best_index_ 0)
  (foreach point_ points_
    (setq dx_ (/ (- (car point_) min_x_) span_x_)
          dy_ (/ (- (cadr point_) min_y_) span_y_)
          score_ (+ (* dx_ dx_) (* dy_ dy_)))
    (if (or (null best_score_)
            (< score_ (- best_score_ 1.0e-10))
            (and (equal score_ best_score_ 1.0e-10)
                 (or (< (cadr point_) (cadr best_))
                     (and (equal (cadr point_) (cadr best_) 1.0e-8)
                          (< (car point_) (car best_))))))
      (setq best_ point_
            best_score_ score_
            best_index_ index_))
    (setq index_ (1+ index_)))
  best_index_
)

(defun TFO:V2:OrderVertices (points_ / first_ head_ tail_)
  ;Remove a repeated closing point, if the source stores one.
  (if (and (> (length points_) 1)
           (equal (car points_) (car (last points_)) 1.0e-8))
    (setq points_ (reverse (cdr (reverse points_)))))
  (if (>= (length points_) 3)
    (progn
      (if (> (TFO:V2:SignedArea points_) 0.0)
        (setq points_ (reverse points_)))
      (setq first_ (TFO:V2:StartIndex points_))
      (setq head_ nil
            tail_ points_)
      (repeat first_
        (setq head_ (cons (car tail_) head_)
              tail_ (cdr tail_)))
      (append tail_ (reverse head_))
    )
  )
)

(defun TFO:V2:Collect (insert_ parent_matrix_ depth_
  / data_ definition_ definition_data_ local_matrix_ child_ child_data_
    child_type_ vertices_ item_ normal_ elevation_ world_ ordered_ results_)
  (setq data_ (entget insert_))
  (if (and data_ (= (cdr (assoc 0 data_)) "INSERT")
           (TFO:Visible data_) (< depth_ 32))
    (progn
      ;DXF 2 is the actual block definition (including dynamic *U... state).
      (setq definition_ (tblobjname "BLOCK" (cdr (assoc 2 data_))))
      (if definition_
        (progn
          (setq definition_data_ (entget definition_))
          (setq local_matrix_
            (TFO:MatrixProduct parent_matrix_
              (TFO:InsertMatrix data_ definition_data_)))
          (setq child_ (entnext definition_))
          (while (and child_
                      (/= (cdr (assoc 0 (entget child_))) "ENDBLK"))
            (setq child_data_ (entget child_))
            (setq child_type_ (cdr (assoc 0 child_data_)))
            (if (TFO:Visible child_data_)
              (cond
                ((= child_type_ "INSERT")
                  (setq results_
                    (append results_
                      (TFO:V2:Collect child_ local_matrix_ (1+ depth_)))))
                ((and (= child_type_ "LWPOLYLINE")
                      (= 1 (logand 1 (TFO:Get 70 child_data_ 0)))
                      (not (vl-some
                        '(lambda (pair_) (and (= (car pair_) 42)
                                              (/= (cdr pair_) 0.0)))
                        child_data_)))
                  (setq normal_ (TFO:Get 210 child_data_ '(0.0 0.0 1.0)))
                  (setq elevation_ (TFO:Get 38 child_data_ 0.0))
                  (setq vertices_ nil)
                  (foreach item_ (TFO:LWVertices child_data_)
                    (setq world_
                      (TFO:Transform local_matrix_
                        (trans
                          (append (car item_) (list elevation_))
                          normal_ 0)
                        nil))
                    (setq vertices_ (cons world_ vertices_)))
                  (setq ordered_ (TFO:V2:OrderVertices (reverse vertices_)))
                  (if ordered_
                    (setq results_
                      (append results_
                        (list (list (cdr (assoc 5 child_data_)) ordered_))))))
              ))
            (setq child_ (entnext child_)))
        )))
  )
  results_
)

(defun TFO:V2:BlockVertices (block_ename_)
  (if (and block_ename_
           (= (cdr (assoc 0 (entget block_ename_))) "INSERT"))
    (TFO:V2:Collect block_ename_ (TFO:Identity) 0)
  )
)

(defun c:FOVERTEX (/ block_ename_ records_ index_ record_)
  (setq block_ename_ (car (entsel "\nSelect facade block: ")))
  (cond
    ((null block_ename_) (princ "\nNo block selected."))
    ((/= (cdr (assoc 0 (entget block_ename_))) "INSERT")
      (princ "\nSelect a block reference (INSERT)."))
    (T
      (setq *TFO:V2:LastVertices*
        (TFO:V2:BlockVertices block_ename_))
      (if *TFO:V2:LastVertices*
        (progn
          (setq index_ 1)
          (foreach record_ *TFO:V2:LastVertices*
            (princ
              (strcat "\nPolyline " (itoa index_)
                      " / handle " (car record_)
                      " / vertices: "
                      (vl-princ-to-string (cadr record_))))
            (setq index_ (1+ index_)))
          (princ
            (strcat "\nStored "
              (itoa (length *TFO:V2:LastVertices*))
              " polyline(s) in *TFO:V2:LastVertices*.")))
        (princ "\nNo visible closed straight LWPOLYLINE found in this block.")))
  )
  (princ)
)

; Presets for FOVSTAMP only. Drawing geometry is assumed to be in mm.
; Scale 1.0 means the stamp's text height is exactly the value below in mm.
(setq tfo-v2-stamp-block_ "facade_1_VERTEX_STAMP_MM_V2")
(setq tfo-v2-stamp-layer_ "TA-FACADE-VERTEX-STAMP")
(setq tfo-v2-stamp-color_ 6)
(setq tfo-v2-stamp-scale_ 0.3) ; multiplier of text height
(setq tfo-v2-stamp-text-height_ 2.5)
(setq tfo-v2-stamp-row-spacing_ 1.5) ; multiplier of text height
(setq tfo-v2-length-factor_ 1.0)
(setq tfo-v2-length-precision_ 2)

(defun TFO:V2:EffectiveName (block_obj_)
  (vlax-get-property block_obj_
    (if (vlax-property-available-p block_obj_ 'EffectiveName)
      'EffectiveName
      'Name))
)

(defun TFO:V2:StampBlock (/ name_ rows_ row_ y_ ok_ block_obj_ unit_result_)
  (setq name_ tfo-v2-stamp-block_)
  (if (not (tblsearch "BLOCK" name_))
    (progn
      (setq ok_ (entmake
        (list '(0 . "BLOCK") (cons 2 name_)
              '(70 . 2) '(10 0.0 0.0 0.0))))
      (setq rows_ (list "ELE" "MAT" "LENGTH" "NAME"))
      ; Four rows symmetrical about (0,0): block basepoint is at its centre.
      (setq y_ (* 1.5 tfo-v2-stamp-row-spacing_ tfo-v2-stamp-text-height_))
      (foreach row_ rows_
        (if (not
          (entmake
            (list '(0 . "ATTDEF") '(100 . "AcDbEntity")
                  '(8 . "0") '(62 . 0) '(100 . "AcDbText")
                  (cons 10 (list 0.0 y_ 0.0))
                  (cons 11 (list 0.0 y_ 0.0))
                  (cons 40 tfo-v2-stamp-text-height_) '(1 . "") '(50 . 0.0)
                  '(72 . 1) '(7 . "Standard") ; horizontally centred
                  '(100 . "AcDbAttributeDefinition") '(280 . 0)
                  (cons 3 row_) (cons 2 row_)
                  '(70 . 0) '(74 . 2) '(280 . 1))))
          (setq ok_ nil))
        (setq y_ (- y_ (* tfo-v2-stamp-row-spacing_ tfo-v2-stamp-text-height_))))
      (if (not (entmake '((0 . "ENDBLK")))) (setq ok_ nil))
      (if (not ok_) (princ "\nCould not create stamp block."))))
  (if (tblsearch "BLOCK" name_)
    (progn
      ; Block.Units = 4: millimeters, including an already existing V2 block.
      (setq block_obj_
        (vla-Item
          (vla-get-Blocks (vla-get-ActiveDocument (vlax-get-acad-object)))
          name_))
      (setq unit_result_ (vl-catch-all-apply 'vla-put-Units (list block_obj_ 4)))
      (if (vl-catch-all-error-p unit_result_)
        (progn
          (princ "\nCould not set stamp block units to millimeters.")
          nil)
        (TFO:CheckBlockTags name_ '("ELE" "MAT" "LENGTH" "NAME")))))
)

(defun c:FOVSTAMP
  (/ block_ename_ block_obj_ records_
     name_ stamp_block_ record_ vertices_ count_ i_
     p_ q_ midpoint_ length_ values_ stamp_ tfo-output)
  (vl-load-com)
  (setq block_ename_ (car (entsel "\nSelect facade block to stamp: ")))
  (cond
    ((null block_ename_) (princ "\nNo block selected."))
    ((/= (cdr (assoc 0 (entget block_ename_))) "INSERT")
      (princ "\nSelect a block reference (INSERT)."))
    ((null (setq records_ (TFO:V2:BlockVertices block_ename_)))
      (princ "\nNo visible closed straight LWPOLYLINE found in this block."))
    (T
      (setq block_obj_ (vlax-ename->vla-object block_ename_))
      (setq name_ (TFO:V2:EffectiveName block_obj_))
      (if (setq stamp_block_ (TFO:V2:StampBlock))
        (progn
          (TFO:Layer tfo-v2-stamp-layer_ tfo-v2-stamp-color_)
          (setq count_ 0)
          (setq *TFO:V2:LastVertices* records_)
          (setq *TFO:V2:LastStamps* nil)
          (foreach record_ records_
            (setq vertices_ (cadr record_))
            (setq i_ 0)
          (while (< i_ (length vertices_))
            (setq p_ (nth i_ vertices_))
            (setq q_ (nth (rem (1+ i_) (length vertices_)) vertices_))
            (setq length_ (* (distance p_ q_) tfo-v2-length-factor_))

            (if (/= length_ 0.0)
              (progn
                (setq midpoint_
                  (mapcar '(lambda (a_ b_) (/ (+ a_ b_) 2.0)) p_ q_))
                (setq values_
                  (list
                    (cons "ELE" "")
                    (cons "MAT" (strcat "LENGTH " (itoa (1+ i_))))
                    (cons "LENGTH" (rtos length_ 2 tfo-v2-length-precision_))
                    (cons "NAME" name_)))
                (setq stamp_
                  (TFO:InsertAttributes stamp_block_ midpoint_
                    tfo-v2-stamp-scale_ (angle p_ q_) values_
                    tfo-v2-stamp-layer_ tfo-v2-stamp-color_))
                (setq *TFO:V2:LastStamps* (cons stamp_ *TFO:V2:LastStamps*))
                (setq count_ (1+ count_))
              )
            )
            (setq i_ (1+ i_))
          )
          )
          (setq *TFO:V2:LastStamps* (reverse *TFO:V2:LastStamps*))
          (princ (strcat "\nFOVSTAMP: created " (itoa count_)
                         " attribute block(s). NAME=" name_ ".")))
    )))
  (princ)
)

(defun c:CLINE ()
  (setq sss_ename_ (car (nentsel "specify Object")))
  (setq sss_obj_ (vlax-ename->vla-object sss_ename_))
  (vla-put-closed sss_obj_ :vlax-true)
)
(princ "\nTA_FACADE_OUTLINE_V2 loaded. Commands: FOVERTEX, FOVSTAMP.")
(princ)
