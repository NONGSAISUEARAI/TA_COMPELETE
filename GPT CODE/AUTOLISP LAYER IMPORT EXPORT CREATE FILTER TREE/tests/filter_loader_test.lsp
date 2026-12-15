;;; Path resolution checks. NETLOAD is simulated for candidate fallback tests;
;;; this suite does not load fixture files as assemblies or change a drawing.
(defun TA-LOAD-TEST:assert (condition message)
  (if (not condition)
    (progn (princ (strcat "\nTA-LOAD-TEST-FAIL: " message)) (exit)))
  (princ (strcat "\nTA-LOAD-TEST-PASS: " message))
)

(defun TA-LOAD-TEST:same-path (a b)
  (and (= (type a) 'STR) (= (type b) 'STR)
    (= (strcase (vl-string-translate "\\" "/" a))
       (strcase (vl-string-translate "\\" "/" b)))))

(defun TA-LOAD-TEST:run (/ base empty bad good missing file actual chosen attempts expected
                         *TA-FFO-DLL-NAME* *TA-FFO-SEARCH-ROOTS*)
  (load "C:/TA/TA_COMPELETE/GPT CODE/AUTOLISP LAYER IMPORT EXPORT CREATE FILTER TREE/LayerFilterTools/TA_FILTER_FROM_OBJECT/TA_FILTER_FROM_OBJECT.lsp")
  (setq base "C:/TA/TA_COMPELETE/GPT CODE/AUTOLISP LAYER IMPORT EXPORT CREATE FILTER TREE/tests/loader-fixtures/"
        empty (strcat base "empty") bad (strcat base "bad")
        good (strcat base "good") missing (strcat base "does-not-exist")
        file "loader-fixture.txt"
        *TA-FFO-DLL-NAME* file)
  (setq actual (TA:FindFileFromPaths_ (list missing nil 42 empty good) file))
  (TA-LOAD-TEST:assert (TA-LOAD-TEST:same-path actual (strcat good "/deep/" file))
    "missing, non-string and empty roots do not block recursive search")
  (TA-LOAD-TEST:assert (= (type actual) 'STR) "finder returns a path string, not T")
  (setq actual (TA:FindFileFromPaths_ (list bad good) file))
  (TA-LOAD-TEST:assert (TA-LOAD-TEST:same-path actual (strcat bad "/" file))
    "generic finder respects path-list order")
  (TA-LOAD-TEST:assert (and (not (TA:FindFileFromPaths_ "not-a-list" file))
                           (not (TA:FindFileFromPaths_ (list good) nil)))
    "invalid finder arguments return nil")
  (setq expected (TA:FindFileFromPaths_ (list good) file))
  ;; Simulate a DLL in the first root that fails NETLOAD/API readiness.
  (defun TA-FFO:try-load-dll (path)
    (setq attempts (append attempts (list path)))
    (TA-LOAD-TEST:same-path path expected))
  (setq chosen (TA-FFO:find-dll-from-list (list missing nil empty bad good good)))
  (TA-LOAD-TEST:assert (and (TA-LOAD-TEST:same-path chosen expected) (= (length attempts) 2))
    "failed load tries next root and stops after first usable DLL")
  (setq attempts nil *TA-FFO-SEARCH-ROOTS* (list empty bad good))
  (defun TA-FFO:net-api-ready-p () nil)
  (TA-LOAD-TEST:assert (and (TA-FFO:ensure-net) (= (length attempts) 2))
    "ensure-net uses configured list before other fallbacks")
  (setq attempts nil)
  (defun TA-FFO:net-api-ready-p () T)
  (TA-LOAD-TEST:assert (and (TA-FFO:ensure-net) (not attempts))
    "already-ready API avoids repeated DLL loading")
  ;; Restore production functions after the simulated-load checks.
  (load "C:/TA/TA_COMPELETE/GPT CODE/AUTOLISP LAYER IMPORT EXPORT CREATE FILTER TREE/LayerFilterTools/TA_FILTER_FROM_OBJECT/TA_FILTER_FROM_OBJECT.lsp")
  (TA-LOAD-TEST:assert (TA-LOAD-TEST:same-path
    (TA-FFO:dll-path-in-root (car *TA-FFO-SEARCH-ROOTS*))
    "C:/TA/TA_COMPELETE/GPT CODE/AUTOLISP LAYER IMPORT EXPORT CREATE FILTER TREE/LayerFilterTools/TA_FILTER_FROM_OBJECT/TA_FILTER_FROM_OBJECT.dll")
    "production configuration finds the actual project DLL")
  (princ "\nTA-LOAD-TEST-ALL-PASSED\n")
  (princ)
)

(TA-LOAD-TEST:run)
