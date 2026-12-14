;;; TA_SPLITBY1.lsp -- Split one curve at intersections with selected cutters.
;;; Windows AutoCAD / Visual LISP. No gap; cutters are left in place.
;;; Targets: LINE, ARC, CIRCLE, LWPOLYLINE, 2D/3D POLYLINE,
;;;          ELLIPSE and SPLINE. Blocks, meshes and non-curves are excluded.
;;; Cutters additionally accept XLINE and RAY. Uses actual 3D intersections.
;;; Load with APPLOAD; run TA_SPLITBY1 (alias SPLIT1).
;;; TA_SPLITHATCH (alias SPLITH) separates one source HATCH into one
;;; independent hatch per selected closed CIRCLE / LWPOLYLINE / POLYLINE.
(vl-load-com)

(defun TA:SB1-curve-p (e / d)
  (and e (setq d (entget e))
    (member (cdr (assoc 0 d))
      '("LINE" "ARC" "CIRCLE" "LWPOLYLINE" "POLYLINE" "ELLIPSE" "SPLINE"))
    (or (/= "POLYLINE" (cdr (assoc 0 d)))
        (= 0 (logand 80 (cdr (assoc 70 d)))))))

(defun TA:SB1-cutter-p (e)
  (or (TA:SB1-curve-p e)
      (member (cdr (assoc 0 (entget e))) '("XLINE" "RAY"))))

(defun TA:SB1-length (e)
  (vlax-curve-getDistAtParam e (vlax-curve-getEndParam e)))

(defun TA:SB1-fail (msg)
  (princ (strcat "\nTA_SPLITBY1: " msg))
  (exit))

(defun TA:SB1-unique (pts tol / out p)
  (foreach p pts
    (if (not (vl-some '(lambda (q) (equal p q tol)) out))
      (setq out (cons p out))))
  (reverse out))

(defun TA:SB1-intersections (target cutters / obj e data pts)
  (setq obj (vlax-ename->vla-object target))
  (foreach e cutters
    (if (and (not (eq target e)) (TA:SB1-cutter-p e))
      (progn
        ;; vlax-invoke returns a flat list in WCS; 0 = acExtendNone.
        (setq data (vl-catch-all-apply 'vlax-invoke
          (list obj 'IntersectWith (vlax-ename->vla-object e) 0)))
        (if (vl-catch-all-error-p data)
          (TA:SB1-fail (strcat "Cannot calculate intersection with handle "
            (cdr (assoc 5 (entget e))) ": "
            (vl-catch-all-error-message data))))
        (while data
          (setq pts (cons (list (car data) (cadr data) (caddr data)) pts)
                data (cdddr data))))))
  (reverse pts))

(defun TA:SB1-points (e pts tol / closed len out p q d)
  (setq closed (vlax-curve-isClosed e) len (TA:SB1-length e))
  (foreach p (TA:SB1-unique pts tol)
    (setq q (vlax-curve-getClosestPointTo e p))
    (if (and q (<= (distance p q) tol))
      (progn
        (setq d (vlax-curve-getDistAtPoint e q))
        ;; Endpoints of an open curve are already boundaries.
        (if (or closed (and (> d tol) (> (- len d) tol)))
          (setq out (cons q out))))))
  (vl-sort (TA:SB1-unique out tol)
    '(lambda (a b) (< (vlax-curve-getDistAtPoint e a)
                      (vlax-curve-getDistAtPoint e b)))))

(defun TA:SB1-copy (e / copy)
  (setq copy (vlax-vla-object->ename (vla-Copy (vlax-ename->vla-object e)))
        ta:sb1-created (cons copy ta:sb1-created))
  copy)

(defun TA:SB1-break (e p q / marker next result err)
  (setq marker (entlast))
  (setq err (vl-catch-all-apply 'command-s
    (list "_.BREAK" e "_F" "_non" (trans p 0 1) "_non" (trans q 0 1))))
  ;; Collect all new main curve entities, skipping POLYLINE vertices/SEQEND.
  ;; Register them even on failure, so the command can remove working copies.
  (setq next marker)
  (while (setq next (entnext next))
    (if (TA:SB1-curve-p next)
      (setq result (cons next result)
            ta:sb1-created (cons next ta:sb1-created))))
  (if (entget e) (setq result (cons e result)))
  (if (vl-catch-all-error-p err)
    (TA:SB1-fail (vl-catch-all-error-message err)))
  result)

(defun TA:SB1-interior-p (e p tol / q d len)
  (and (setq q (vlax-curve-getClosestPointTo e p))
       (<= (distance q p) tol)
       (setq d (vlax-curve-getDistAtPoint e q)
             len (TA:SB1-length e))
       (> d tol) (> (- len d) tol)))

(defun TA:SB1-split (e pts tol / closed pieces a b p part new found expected sum)
  ;; Work exclusively on copies. The caller commits only after validation.
  (setq closed (vlax-curve-isClosed e))
  (if closed
    (progn
      (if (< (length pts) 2)
        (TA:SB1-fail "A closed curve needs at least two distinct cut points."))
      (setq a (TA:SB1-copy e) b (TA:SB1-copy e))
      ;; Complementary BREAKs retain both sides of a closed curve.
      (setq pieces (append
        (TA:SB1-break a (car pts) (cadr pts))
        (TA:SB1-break b (cadr pts) (car pts))))
      (if (or (/= 2 (length pieces))
              (vl-some 'vlax-curve-isClosed pieces))
        (TA:SB1-fail "AutoCAD could not open this closed curve safely."))
      (setq expected (length pts) pts (cddr pts)))
    (setq pieces (list (TA:SB1-copy e)) expected (1+ (length pts))))
  (foreach p pts
    (setq new nil found nil)
    (foreach part pieces
      (if (and (not found) (TA:SB1-interior-p part p tol))
        (progn
          (setq a (TA:SB1-break part p p))
          (if (/= 2 (length a))
            (TA:SB1-fail "AutoCAD did not produce two pieces at a cut point."))
          (setq new (append a new) found T))
        (setq new (cons part new))))
    (if (not found) (TA:SB1-fail "A cut point could not be located on a working piece."))
    (setq pieces new))
  (setq sum 0.0)
  (foreach part pieces
    (if (<= (TA:SB1-length part) tol)
      (TA:SB1-fail "A zero-length piece was detected."))
    (setq sum (+ sum (TA:SB1-length part))))
  (if (or (/= expected (length pieces))
          (> (abs (- sum (TA:SB1-length e)))
             (max (* 10.0 tol) (* 1e-8 (TA:SB1-length e)))))
    (TA:SB1-fail "Piece count or total length check failed; original retained."))
  pieces)

(defun TA:SB1-cleanup (entities / e)
  (foreach e entities
    (if (entget e) (vl-catch-all-apply 'entdel (list e)))))

(defun c:TA_SPLITBY1 (/ *error* doc oldvars undo target ss cutters i e p pair skip
                         len tol pts pieces ta:sb1-created ta:sb1-deleted)
  (defun *error* (msg)
    (TA:SB1-cleanup ta:sb1-created)
    (if (and ta:sb1-deleted (not (entget ta:sb1-deleted)))
      (entdel ta:sb1-deleted))
    (foreach pair oldvars (setvar (car pair) (cdr pair)))
    (if undo (vla-EndUndoMark doc))
    (if (and msg (not (wcmatch (strcase msg) "*CANCEL*,*QUIT*,*EXIT*")))
      (princ (strcat "\nTA_SPLITBY1 error: " msg)))
    (princ))
  (setq target (car (entsel "\nSelect ONE curve to split (not a block): ")))
  (cond
    ((null target) (princ "\nNothing selected."))
    ((not (TA:SB1-curve-p target))
      (princ "\nSelect LINE / Polyline / ARC / CIRCLE / ELLIPSE / SPLINE. Blocks and non-curves are excluded."))
    ((/= 0 (logand 4 (cdr (assoc 70
         (tblsearch "LAYER" (cdr (assoc 8 (entget target))))))))
      (princ "\nThe target layer is locked."))
    (T
      (princ "\nSelect cutting objects (blocks and non-curves will be skipped): ")
      (if (setq ss (ssget))
        (progn
          (setq i 0 skip 0)
          (repeat (sslength ss)
            (setq e (ssname ss i) i (1+ i))
            (cond
              ((eq e target))
              ((TA:SB1-cutter-p e) (setq cutters (cons e cutters)))
              (T (setq skip (1+ skip)))))
          (setq len (TA:SB1-length target) tol (max 1e-7 (* len 1e-10))
                pts (TA:SB1-points target
                      (TA:SB1-intersections target cutters) tol))
          (cond
            ((null pts) (princ "\nNo distinct interior intersection points found."))
            ((and (vlax-curve-isClosed target) (< (length pts) 2))
              (princ "\nOnly one cut point: a closed curve needs at least two."))
            (T
              (setq doc (vla-get-ActiveDocument (vlax-get-acad-object))
                    oldvars (mapcar '(lambda (v) (cons v (getvar v)))
                                    '("CMDECHO" "OSMODE" "3DOSMODE")))
              (vla-StartUndoMark doc)
              (setq undo T)
              (setvar "CMDECHO" 0)
              (setvar "OSMODE" 0)
              (setvar "3DOSMODE" 0)
              (setq pieces (TA:SB1-split target pts tol))
              ;; Validate that every requested point is a shared boundary.
              (foreach p pts
                (setq i 0)
                (foreach e pieces
                  (if (or (equal p (vlax-curve-getStartPoint e) tol)
                          (equal p (vlax-curve-getEndPoint e) tol))
                    (setq i (1+ i))))
                (if (< i 2) (TA:SB1-fail "Cut boundary validation failed; original retained.")))
              (if (not (entdel target))
                (TA:SB1-fail "Cannot erase original; working copies removed."))
              (setq ta:sb1-deleted target)
              (foreach pair oldvars (setvar (car pair) (cdr pair)))
              (vla-EndUndoMark doc)
              (setq undo nil ta:sb1-created nil ta:sb1-deleted nil)
              (princ (strcat "\nSplit at " (itoa (length pts)) " points into "
                             (itoa (length pieces)) " pieces. Cutters retained."))))
          (if (> skip 0)
            (princ (strcat "\nSkipped " (itoa skip) " block/non-curve object(s).")))))))
  (princ))

(defun c:SPLIT1 () (c:TA_SPLITBY1))

;;; ------------------------------------------------------------------------
;;; Separate one hatch into independent hatches using selected closed loops.

(defun TA:SB1H-hatch-p (e)
  (and e (= "HATCH" (cdr (assoc 0 (entget e))))))

(defun TA:SB1H-boundary-p (e / d typ)
  (and e
       (setq d (entget e)
             typ (cdr (assoc 0 d)))
       (cond
         ((= typ "CIRCLE") T)
         ((member typ '("LWPOLYLINE" "POLYLINE"))
          (and (TA:SB1-curve-p e) (vlax-curve-isClosed e)))
         (T nil))))

(defun TA:SB1H-layer-locked-p (e / d layer)
  (and (setq d (entget e)
             layer (tblsearch "LAYER" (cdr (assoc 8 d))))
       (/= 0 (logand 4 (cdr (assoc 70 layer))))))

(defun TA:SB1H-same-owner-p (a b)
  (equal (cdr (assoc 330 (entget a)))
         (cdr (assoc 330 (entget b)))))

(defun TA:SB1H-fail (msg)
  (princ (strcat "\nTA_SPLITHATCH: " msg))
  (exit))

(defun TA:SB1H-copy-prop (source destination property / value result)
  (if (and (vlax-property-available-p source property)
           (vlax-property-available-p destination property T))
    (progn
      (setq value (vl-catch-all-apply 'vlax-get-property
                    (list source property)))
      (if (not (vl-catch-all-error-p value))
        (progn
          (setq result (vl-catch-all-apply 'vlax-put-property
                         (list destination property value)))
          (not (vl-catch-all-error-p result)))))))

(defun TA:SB1H-copy-properties (source destination hatch-type / property)
  ;; Entity appearance plus hatch pattern alignment/settings.
  (foreach property
    '(Layer Linetype LinetypeScale Lineweight Material PlotStyleName
      Color TrueColor EntityTransparency Visible HatchStyle Origin
      PatternAngle PatternScale PatternSpace PatternDouble ISOPenWidth
      BackgroundColor)
    (TA:SB1H-copy-prop source destination property))
  (if (= hatch-type 1)
    (foreach property
      '(GradientAngle GradientCentered GradientColor1 GradientColor2)
      (TA:SB1H-copy-prop source destination property))))

(defun TA:SB1H-delete-object (object)
  (if object (vl-catch-all-apply 'vla-Delete (list object))))

(defun TA:SB1H-value-list (value / inner)
  (cond
    ((vlax-objectp value) (list value))
    ((= (type value) 'VARIANT)
     (TA:SB1H-value-list (vlax-variant-value value)))
    ((= (type value) 'SAFEARRAY)
     (vlax-safearray->list value))
    (T nil)))

(defun TA:SB1H-track-temp (object / e)
  (setq e (vlax-vla-object->ename object)
        ta:sb1h-temp (cons e ta:sb1h-temp))
  object)

(defun TA:SB1H-source-regions (source / marker err next regions)
  ;; Recreate Boundary as REGION preserves the actual source hatch footprint,
  ;; including curved edges and islands, without associating it to the hatch.
  (setq marker (entlast)
        err (vl-catch-all-apply 'command-s
              (list "_.-HATCHEDIT" source "_Boundary" "_Region" "_No"))
        next marker)
  (while (setq next (entnext next))
    (if (= "REGION" (cdr (assoc 0 (entget next))))
      (progn
        (setq ta:sb1h-temp (cons next ta:sb1h-temp)
              regions (cons (vlax-ename->vla-object next) regions)))))
  (if (vl-catch-all-error-p err)
    (TA:SB1H-fail (strcat "Cannot recreate the source HATCH boundary: "
                     (vl-catch-all-error-message err))))
  (if (null regions)
    (TA:SB1H-fail "AutoCAD did not create a REGION from the source HATCH."))
  (reverse regions))

(defun TA:SB1H-add-region (owner boundary / loop result objects)
  (setq loop (vlax-make-safearray vlax-vbObject '(0 . 0)))
  (vlax-safearray-put-element loop 0 (vlax-ename->vla-object boundary))
  (setq result (vl-catch-all-apply 'vla-AddRegion (list owner loop)))
  (if (vl-catch-all-error-p result)
    (TA:SB1H-fail (strcat "Cannot make a REGION from boundary handle "
                     (cdr (assoc 5 (entget boundary))) ": "
                     (vl-catch-all-error-message result))))
  (setq objects (TA:SB1H-value-list result))
  (if (/= 1 (length objects))
    (TA:SB1H-fail "A selected boundary did not produce exactly one REGION."))
  (TA:SB1H-track-temp (car objects)))

(defun TA:SB1H-point-list (value)
  (cond
    ((= (type value) 'VARIANT)
     (TA:SB1H-point-list (vlax-variant-value value)))
    ((= (type value) 'SAFEARRAY)
     (vlax-safearray->list value))
    (T value)))

(defun TA:SB1H-box (object / low high)
  (vla-GetBoundingBox object 'low 'high)
  (list (TA:SB1H-point-list low) (TA:SB1H-point-list high)))

(defun TA:SB1H-box-overlap-p (a b tol / amin amax bmin bmax i ok)
  (setq amin (car a) amax (cadr a)
        bmin (car b) bmax (cadr b)
        i 0 ok T)
  (while (and ok (< i 3))
    (if (or (> (nth i amin) (+ (nth i bmax) tol))
            (> (nth i bmin) (+ (nth i amax) tol)))
      (setq ok nil))
    (setq i (1+ i)))
  ok)

(defun TA:SB1H-box-contained-p (inner outer tol / imin imax omin omax i ok)
  (setq imin (car inner) imax (cadr inner)
        omin (car outer) omax (cadr outer)
        i 0 ok T)
  (while (and ok (< i 3))
    (if (or (< (nth i imin) (- (nth i omin) tol))
            (> (nth i imax) (+ (nth i omax) tol)))
      (setq ok nil))
    (setq i (1+ i)))
  ok)

(defun TA:SB1H-copy-region (region / copy)
  (setq copy (vl-catch-all-apply 'vla-Copy (list region)))
  (if (vl-catch-all-error-p copy)
    (TA:SB1H-fail (strcat "Cannot copy a temporary REGION: "
                     (vl-catch-all-error-message copy))))
  (TA:SB1H-track-temp copy))

(defun TA:SB1H-intersection-region
       (source-region boundary-region / source-box boundary-box source-copy
        boundary-copy source-area result-area area-tol err accept)
  (setq source-box (TA:SB1H-box source-region)
        boundary-box (TA:SB1H-box boundary-region))
  (if (TA:SB1H-box-overlap-p source-box boundary-box 1e-8)
    (progn
      (setq source-copy (TA:SB1H-copy-region source-region)
            boundary-copy (TA:SB1H-copy-region boundary-region)
            source-area (vla-get-Area source-copy)
            area-tol (max 1e-10 (* source-area 1e-10))
            err (vl-catch-all-apply 'vla-Boolean
                  (list source-copy 1 boundary-copy))) ; 1 = acIntersection
      (if (vl-catch-all-error-p err)
        (TA:SB1H-fail (strcat "REGION intersection failed: "
                         (vl-catch-all-error-message err))))
      ;; Boolean normally consumes the second region; delete it if it remains.
      (TA:SB1H-delete-object boundary-copy)
      (setq result-area (vl-catch-all-apply 'vla-get-Area (list source-copy)))
      (if (not (vl-catch-all-error-p result-area))
        (setq accept
          (and (> result-area area-tol)
               (or (< result-area (- source-area area-tol))
                   ;; AutoCAD leaves operand 1 unchanged when there is no
                   ;; intersection.  An unchanged result is valid only when
                   ;; the source region is wholly inside the selected loop.
                   (TA:SB1H-box-contained-p source-box boundary-box 1e-8)))))
      (if accept
        source-copy
        (progn (TA:SB1H-delete-object source-copy) nil)))))

(defun TA:SB1H-make-hatch
       (owner source regions boundary / hatch-type pattern-type pattern-name
        loops loop hatch err hatch-ename area region)
  (setq hatch-type (vla-get-HatchObjectType source))
  (if (= hatch-type 0)
    (setq pattern-type (vla-get-PatternType source)
          pattern-name (vla-get-PatternName source))
    (setq pattern-type 0
          pattern-name (vla-get-GradientName source)))
  (foreach region regions
    (setq loop (vlax-make-safearray vlax-vbObject '(0 . 0)))
    (vlax-safearray-put-element loop 0 region)
    (setq loops (cons loop loops)))
  (setq loops (reverse loops))
  (setq hatch (vl-catch-all-apply 'vla-AddHatch
                (list owner pattern-type pattern-name :vlax-false hatch-type)))
  (if (vl-catch-all-error-p hatch)
    (TA:SB1H-fail (strcat "Cannot create hatch: "
                     (vl-catch-all-error-message hatch))))
  ;; Autodesk requires AppendOuterLoop to be the first operation on a new hatch.
  (setq ta:sb1h-pending hatch
        err (vl-catch-all-apply 'vla-AppendOuterLoop
              (list hatch (car loops))))
  (if (vl-catch-all-error-p err)
    (TA:SB1H-fail (strcat "Boundary handle "
                     (cdr (assoc 5 (entget boundary)))
                     " did not produce a valid hatch intersection: "
                     (vl-catch-all-error-message err))))
  (setq hatch-ename (vlax-vla-object->ename hatch)
        ta:sb1h-created (cons hatch-ename ta:sb1h-created)
        ta:sb1h-pending nil)
  (foreach loop (cdr loops)
    (setq err (vl-catch-all-apply 'vla-AppendOuterLoop (list hatch loop)))
    (if (vl-catch-all-error-p err)
      (TA:SB1H-fail (strcat "Cannot append an intersection loop: "
                       (vl-catch-all-error-message err)))))
  (TA:SB1H-copy-properties source hatch hatch-type)
  (setq err (vl-catch-all-apply 'vla-Evaluate (list hatch)))
  (if (vl-catch-all-error-p err)
    (TA:SB1H-fail (strcat "Cannot evaluate hatch for boundary handle "
                     (cdr (assoc 5 (entget boundary))) ": "
                     (vl-catch-all-error-message err))))
  (setq area (vl-catch-all-apply 'vla-get-Area (list hatch)))
  (if (or (vl-catch-all-error-p area) (<= area 1e-12))
    (TA:SB1H-fail "A new hatch has no measurable area."))
  hatch-ename)

(defun c:TA_SPLITHATCH
       (/ *error* doc oldvars undo source source-object owner ss boundaries
        skipped nohit i e pair created source-regions source-region
        boundary-region result-region result-regions ta:sb1h-created
        ta:sb1h-deleted ta:sb1h-pending
        ta:sb1h-temp)
  (defun *error* (msg)
    (TA:SB1H-delete-object ta:sb1h-pending)
    (TA:SB1-cleanup ta:sb1h-created)
    (TA:SB1-cleanup ta:sb1h-temp)
    (if (and ta:sb1h-deleted (not (entget ta:sb1h-deleted)))
      (entdel ta:sb1h-deleted))
    (foreach pair oldvars (setvar (car pair) (cdr pair)))
    (if undo (vla-EndUndoMark doc))
    (if (and msg (not (wcmatch (strcase msg) "*CANCEL*,*QUIT*,*EXIT*")))
      (princ (strcat "\nTA_SPLITHATCH error: " msg)))
    (princ))
  (setq source (car (entsel "\nSelect source HATCH to separate: ")))
  (cond
    ((null source) (princ "\nNothing selected."))
    ((not (TA:SB1H-hatch-p source))
     (princ "\nThe first object must be a HATCH."))
    ((TA:SB1H-layer-locked-p source)
     (princ "\nThe source HATCH layer is locked."))
    (T
     (princ "\nSelect closed CIRCLE / Polyline boundaries: ")
     (if (setq ss (ssget '((0 . "CIRCLE,LWPOLYLINE,POLYLINE"))))
       (progn
         (setq i 0 skipped 0)
         (repeat (sslength ss)
           (setq e (ssname ss i)
                 i (1+ i))
           (if (and (TA:SB1H-boundary-p e)
                    (TA:SB1H-same-owner-p source e))
             (setq boundaries (cons e boundaries))
             (setq skipped (1+ skipped))))
         (if (null boundaries)
           (princ "\nNo valid closed boundary was selected in the HATCH space.")
           (progn
             (setq doc (vla-get-ActiveDocument (vlax-get-acad-object))
                   source-object (vlax-ename->vla-object source)
                   owner (vlax-ename->vla-object
                           (cdr (assoc 330 (entget source))))
                   oldvars (mapcar '(lambda (v) (cons v (getvar v)))
                                   '("CMDECHO")))
             (vla-StartUndoMark doc)
             (setq undo T)
             (setvar "CMDECHO" 0)
             (setq source-regions (TA:SB1H-source-regions source)
                   nohit 0)
             (foreach e (reverse boundaries)
               (setq boundary-region (TA:SB1H-add-region owner e)
                     result-regions nil)
               (foreach source-region source-regions
                 (if (setq result-region
                       (TA:SB1H-intersection-region
                         source-region boundary-region))
                   (setq result-regions
                     (cons result-region result-regions))))
               (if result-regions
                 (setq created
                   (cons (TA:SB1H-make-hatch owner source-object
                           (reverse result-regions) e) created))
                 (setq nohit (1+ nohit))))
             (if (null created)
               (TA:SB1H-fail
                 "None of the selected boundaries overlaps the source HATCH."))
             (if (not (entdel source))
               (TA:SB1H-fail "Cannot erase source HATCH; new hatches removed."))
             (setq ta:sb1h-deleted source)
             (TA:SB1-cleanup ta:sb1h-temp)
             (setq ta:sb1h-temp nil)
             (foreach pair oldvars (setvar (car pair) (cdr pair)))
             (vla-Regen doc 1)
             (vla-EndUndoMark doc)
             (setq undo nil
                   ta:sb1h-created nil
                   ta:sb1h-deleted nil)
             (princ (strcat "\nSeparated source HATCH into "
                            (itoa (length created))
                            " intersection hatch object(s). Boundaries retained."))
             (if (> nohit 0)
               (princ (strcat "\nNo source-hatch overlap in "
                              (itoa nohit) " selected boundary object(s).")))))
         (if (> skipped 0)
           (princ (strcat "\nSkipped " (itoa skipped)
                          " open, unsupported, or different-space object(s).")))))))
  (princ))

(defun c:SPLITH () (c:TA_SPLITHATCH))
(defun c:SPLITHATCH () (c:TA_SPLITHATCH))

(princ "\nLoaded TA_SPLITBY1. Commands: TA_SPLITBY1/SPLIT1 and TA_SPLITHATCH/SPLITH.")
(princ)
