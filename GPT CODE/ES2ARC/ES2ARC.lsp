;;; ES2ARC - approximate planar ELLIPSE/SPLINE with circular ARC/LINE entities.
;;; PL2ARC - fit many straight LWPOLYLINE vertices to ARC/LINE entities.
;;; AutoCAD for Windows. Original objects are retained. Distances are drawing units.
;;; Tolerance is checked at 15 interior samples per fitted span, not a certified bound.
;;; Adjacent pieces share endpoints; tangent continuity is not guaranteed.
(vl-load-com)

(defun es2a:add (a b) (mapcar '+ a b))
(defun es2a:sub (a b) (mapcar '- a b))
(defun es2a:mul (a k) (mapcar '(lambda (x) (* x k)) a))
(defun es2a:dot (a b) (apply '+ (mapcar '* a b)))
(defun es2a:cross (a b)
  (list (- (* (cadr a) (caddr b)) (* (caddr a) (cadr b)))
        (- (* (caddr a) (car b)) (* (car a) (caddr b)))
        (- (* (car a) (cadr b)) (* (cadr a) (car b)))))
(defun es2a:ang (v x n / a)
  (setq a (atan (es2a:dot n (es2a:cross x v)) (es2a:dot x v)))
  (if (< a 0.0) (+ a (* 2.0 pi)) a))

;;; Fit descriptor: (ARC start end center normal radius sweep), or (LINE start end).
(defun es2a:fit (a b c / u v w w2 cen n r)
  (setq u (es2a:sub b a) v (es2a:sub c a)
        w (es2a:cross u v) w2 (es2a:dot w w))
  (if (or (< (distance a c) 1e-10)
          (< w2 (* 1e-18 (max 1e-20 (* (es2a:dot u u) (es2a:dot v v))))))
    (list 'LINE a c)
    (progn
      (setq cen (es2a:add a
                  (es2a:mul
                    (es2a:add (es2a:mul (es2a:cross v w) (es2a:dot u u))
                              (es2a:mul (es2a:cross w u) (es2a:dot v v)))
                    (/ 1.0 (* 2.0 w2))))
            n (es2a:mul w (/ 1.0 (sqrt w2))) r (distance a cen))
      (list 'ARC a c cen n r
        (es2a:ang (es2a:sub c cen) (es2a:sub a cen) n)))))

(defun es2a:error (p fit / a b v d q cen n z projected theta)
  (setq a (cadr fit) b (caddr fit))
  (if (= (car fit) 'LINE)
    (progn
      (setq v (es2a:sub b a) d (es2a:dot v v)
            q (if (< d 1e-24) 0.0
                (max 0.0 (min 1.0 (/ (es2a:dot (es2a:sub p a) v) d)))))
      (distance p (es2a:add a (es2a:mul v q))))
    (progn
      (setq cen (nth 3 fit) n (nth 4 fit) v (es2a:sub p cen)
            z (es2a:dot v n) projected (es2a:sub v (es2a:mul n z))
            theta (es2a:ang projected (es2a:sub a cen) n))
      (if (<= theta (+ (nth 6 fit) 1e-10))
        (sqrt (+ (* z z) (expt (- (distance '(0.0 0.0 0.0) projected) (nth 5 fit)) 2)))
        (min (distance p a) (distance p b))))))

;;; es2a:pieces, es2a:count, es2a:failed are local to the caller (dynamic scope).
(defun es2a:span (obj lo hi tol depth / mid a b c fit err i p)
  (if (not es2a:failed)
    (progn
      (setq mid (* 0.5 (+ lo hi))
            a (vlax-curve-getPointAtParam obj lo)
            b (vlax-curve-getPointAtParam obj mid)
            c (vlax-curve-getPointAtParam obj hi)
            fit (es2a:fit a b c) err 0.0 i 1)
      (repeat 15
        (setq p (vlax-curve-getPointAtParam obj (+ lo (* (/ i 16.0) (- hi lo))))
              err (max err (es2a:error p fit)) i (1+ i)))
      (cond
        ((<= err tol)
          (if (>= es2a:count 10000)
            (setq es2a:failed T)
            (setq es2a:pieces (cons fit es2a:pieces) es2a:count (1+ es2a:count))))
        ((or (>= depth 18) (= mid lo) (= mid hi)) (setq es2a:failed T))
        (T (es2a:span obj lo mid tol (1+ depth))
           (es2a:span obj mid hi tol (1+ depth)))))))

(defun es2a:convert (en tol / obj data lo hi breaks pair i es2a:pieces es2a:count es2a:failed)
  (setq obj en data (entget en))
  (if (not (vlax-curve-isPlanar obj))
    nil
    (progn
      (setq lo (vlax-curve-getStartParam obj) hi (vlax-curve-getEndParam obj)
            breaks (list lo hi) i 1 es2a:count 0)
      ;; Seed spans prevent closed curves from collapsing to coincident endpoints.
      (repeat 7
        (setq breaks (cons (+ lo (* (/ i 8.0) (- hi lo))) breaks) i (1+ i)))
      ;; Respect SPLINE knot boundaries, including repeated knots/corners.
      (if (= (cdr (assoc 0 data)) "SPLINE")
        (foreach pair data
          (if (and (= (car pair) 40) (> (cdr pair) lo) (< (cdr pair) hi))
            (setq breaks (cons (cdr pair) breaks)))))
      (setq breaks (vl-sort breaks '<))
      (while (and (cdr breaks) (not es2a:failed))
        (es2a:span obj (car breaks) (cadr breaks) tol 0)
        (setq breaks (cdr breaks)))
      (if (not es2a:failed) (reverse es2a:pieces)))))

(defun es2a:emit (fit props / a b cen n oc sa ea)
  (setq a (cadr fit) b (caddr fit))
  (if (= (car fit) 'LINE)
    (if (> (distance a b) 1e-10)
      (entmake (append '((0 . "LINE")) props (list (cons 10 a) (cons 11 b)))))
    (progn
      (setq cen (nth 3 fit) n (nth 4 fit) oc (trans cen 0 n)
            sa (es2a:ang (es2a:sub (trans a 0 n) oc) '(1.0 0.0 0.0) '(0.0 0.0 1.0))
            ea (es2a:ang (es2a:sub (trans b 0 n) oc) '(1.0 0.0 0.0) '(0.0 0.0 1.0)))
      (entmake (append '((0 . "ARC")) props
        (list (cons 10 oc) (cons 40 (nth 5 fit)) (cons 50 sa) (cons 51 ea) (cons 210 n)))))))

(defun c:ES2ARC (/ *error* marked made ss tol i en data layer pieces props
                   fit result created skipped arcs lines failed pair)
  (defun *error* (msg)
    (foreach en made (if (entget en) (entdel en)))
    (if marked (command-s "_.UNDO" "_End"))
    (if (and msg (not (wcmatch (strcase msg) "*CANCEL*,*QUIT*,*BREAK*")))
      (princ (strcat "\nES2ARC: " msg)))
    (princ))
  (princ "\nSelect ELLIPSE / planar SPLINE objects (originals will be kept): ")
  (if (setq ss (ssget '((0 . "ELLIPSE,SPLINE"))))
    (progn
      (initget 6)
      (setq tol (getdist "\nApproximation tolerance in drawing units <0.1>: "))
      (if (null tol) (setq tol 0.1))
      (command-s "_.UNDO" "_Begin")
      (setq marked T i 0 skipped 0 arcs 0 lines 0)
      (repeat (sslength ss)
        (setq en (ssname ss i) data (entget en) i (1+ i)
              layer (tblsearch "LAYER" (cdr (assoc 8 data))) pieces nil)
        (if (= 0 (logand 4 (cdr (assoc 70 layer))))
          (progn
            (setq result (vl-catch-all-apply 'es2a:convert (list en tol)))
            (if (not (vl-catch-all-error-p result)) (setq pieces result))))
        (if (null pieces)
          (setq skipped (1+ skipped))
          (progn
            (setq props nil created nil failed nil)
            (foreach pair data
              (if (member (car pair) '(8 6 48 62 420 430 440 370 390))
                (setq props (cons pair props))))
            (foreach fit pieces
              (if (not failed)
                (if (and (= (car fit) 'LINE) (<= (distance (cadr fit) (caddr fit)) 1e-10))
                  nil
                  (progn
                    (setq result (es2a:emit fit props))
                    (if result
                      (setq created (cons (entlast) created) made (cons (entlast) made))
                      (setq failed T))))))
            (if failed
              (progn
                (foreach en created
                  (entdel en) (setq made (vl-remove en made)))
                (setq skipped (1+ skipped)))
              (foreach en created
                (if (= (cdr (assoc 0 (entget en))) "ARC")
                  (setq arcs (1+ arcs)) (setq lines (1+ lines))))))))
      (command-s "_.UNDO" "_End") (setq marked nil)
      (princ (strcat "\nCreated " (itoa arcs) " ARC, " (itoa lines) " LINE. Skipped "
                     (itoa skipped) " object(s). Originals kept. UNDO reverses this command."))
      (if (> skipped 0)
        (princ "\nSkipped: nonplanar curves, locked layers, invalid curves, or fitting limit reached."))))
  (princ))

;;; PL2ARC: fit many straight LWPOLYLINE vertices to ARC/LINE pieces.
;;; The tolerance measures deviation of SOURCE VERTICES from each fitted piece.
;;; This recovers an intended smooth curve; it does not bound deviation from
;;; every point on the original straight polyline segments.
(defun es2a:pl-vertices (en / data elev points item normal)
  (setq data (entget en)
        elev (cond ((cdr (assoc 38 data))) (0.0))
        normal (cond ((cdr (assoc 210 data))) ('(0.0 0.0 1.0))))
  (if (and (= (cdr (assoc 0 data)) "LWPOLYLINE")
           (not (vl-some '(lambda (item)
                           (and (= (car item) 42) (/= (cdr item) 0.0))) data)))
    (progn
      (foreach item data
        (if (= (car item) 10)
          (setq points
            (cons
              (trans (append (cdr item) (list elev)) normal 0)
              points))))
      (setq points (reverse points))
      (if (and (> (length points) 1)
               (equal (car points) (car (last points)) 1e-10))
        (setq points (reverse (cdr (reverse points)))))
      (if (>= (length points) 2)
        (if (= 1 (logand 1 (cdr (assoc 70 data))))
          (append points (list (car points)))
          points))
    )
  )
)

(defun es2a:pl-fitspan (points start finish tol / middle fit index err)
  (setq middle (fix (/ (+ start finish) 2)))
  (setq fit
    (es2a:fit
      (nth start points)
      (nth middle points)
      (nth finish points)))
  ;Three arbitrary corner vertices always define a circle; require at least
  ;four samples for a fitted ARC. Keep individual LINE segments otherwise.
  (if (and (= (car fit) 'ARC)
           (or (< (- finish start) 3)
               (> (nth 6 fit) (+ pi 1e-8))))
    (setq fit nil))
  (setq index (1+ start)
        err 0.0)
  (while (and fit (< index finish) (<= err tol))
    (setq err (max err (es2a:error (nth index points) fit)))
    (setq index (1+ index)))
  (if (and fit (<= err tol)) fit)
)

(defun es2a:pl-convert (en tol / points start finish bestend bestfit candidate pieces limit)
  (if (setq points (es2a:pl-vertices en))
    (progn
      (setq start 0
            limit (1- (length points)))
      (while (< start limit)
        (setq bestend (1+ start)
              bestfit (list 'LINE (nth start points) (nth bestend points))
              finish (+ start 3))
        ;Extend each piece as far as its vertex-fit stays within tolerance.
        (while (<= finish limit)
          (setq candidate (es2a:pl-fitspan points start finish tol))
          (if candidate
            (setq bestfit candidate
                  bestend finish
                  finish (1+ finish))
            (setq finish (1+ limit))))
        (if (>= (length pieces) 10000)
          (setq pieces nil start limit)
          (setq pieces (cons bestfit pieces)
                start bestend)))
      (reverse pieces)
    )
  )
)

(defun c:PL2ARC (/ *error* marked made ss tol i en data layer pieces props
                   fit result created skipped arcs lines failed pair)
  (defun *error* (msg)
    (foreach en made (if (entget en) (entdel en)))
    (if marked (command-s "_.UNDO" "_End"))
    (if (and msg (not (wcmatch (strcase msg) "*CANCEL*,*QUIT*,*BREAK*")))
      (princ (strcat "\nPL2ARC: " msg)))
    (princ))
  (princ "\nSelect straight-segment LWPOLYLINE objects (originals will be kept): ")z
  (if (setq ss (ssget '((0 . "LWPOLYLINE"))))
    (progn
      (initget 6)
      (setq tol (getdist "\nVertex-fit tolerance in drawing units <0.1>: "))
      (if (null tol) (setq tol 0.1))
      (command-s "_.UNDO" "_Begin")
      (setq marked T i 0 skipped 0 arcs 0 lines 0)
      (repeat (sslength ss)
        (setq en (ssname ss i) data (entget en) i (1+ i)
              layer (tblsearch "LAYER" (cdr (assoc 8 data))) pieces nil)
        (if (= 0 (logand 4 (cdr (assoc 70 layer))))
          (progn
            (setq result (vl-catch-all-apply 'es2a:pl-convert (list en tol)))
            (if (not (vl-catch-all-error-p result)) (setq pieces result))))
        (if (null pieces)
          (setq skipped (1+ skipped))
          (progn
            (setq props nil created nil failed nil)
            (foreach pair data
              (if (member (car pair) '(8 6 48 62 420 430 440 370 390))
                (setq props (cons pair props))))
            (foreach fit pieces
              (if (not failed)
                (progn
                  (setq result (es2a:emit fit props))
                  (if result
                    (setq created (cons (entlast) created)
                          made (cons (entlast) made))
                    (setq failed T)))))
            (if failed
              (progn
                (foreach en created
                  (entdel en) (setq made (vl-remove en made)))
                (setq skipped (1+ skipped)))
              (foreach en created
                (if (= (cdr (assoc 0 (entget en))) "ARC")
                  (setq arcs (1+ arcs))
                  (setq lines (1+ lines))))))))
      (command-s "_.UNDO" "_End")
      (setq marked nil)
      (princ (strcat "\nCreated " (itoa arcs) " ARC, " (itoa lines)
                     " LINE. Skipped " (itoa skipped)
                     " object(s). Originals kept. UNDO reverses this command."))
      (if (> skipped 0)
        (princ "\nSkipped: bulged polylines, locked layers, invalid geometry, or fitting limit reached."))))
  (princ))

(princ "\nLoaded ES2ARC and PL2ARC. Type ES2ARC or PL2ARC.")
(princ)
