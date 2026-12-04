import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const ConfirmContext = createContext(null);

/**
 * @typedef {Object} ConfirmOptions
 * @property {string} title
 * @property {string} [message]
 * @property {string} [confirmLabel]
 * @property {string} [cancelLabel]
 * @property {"default" | "danger"} [variant]
 */

export function ConfirmProvider({ children }) {
  const [dialog, setDialog] = useState(null);

  const confirm = useCallback(
    /** @param {ConfirmOptions} opts */
    (opts) => {
      return new Promise((resolve) => {
        setDialog({
          confirmLabel: "Confirm",
          cancelLabel: "Cancel",
          variant: "default",
          ...opts,
          resolve,
        });
      });
    },
    [],
  );

  const finish = useCallback((value) => {
    setDialog((d) => {
      if (d) d.resolve(value);
      return null;
    });
  }, []);

  const value = useMemo(() => ({ confirm }), [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      {dialog ? (
        <ConfirmModal
          title={dialog.title}
          message={dialog.message}
          confirmLabel={dialog.confirmLabel}
          cancelLabel={dialog.cancelLabel}
          variant={dialog.variant}
          onResolve={finish}
        />
      ) : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used within ConfirmProvider");
  return ctx;
}

function ConfirmModal({ title, message, confirmLabel, cancelLabel, variant, onResolve }) {
  const panelRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onResolve(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onResolve]);

  useEffect(() => {
    const t = window.setTimeout(() => panelRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, []);

  const confirmClass =
    variant === "danger"
      ? "border-[rgba(255,90,90,0.45)] bg-[rgba(255,90,90,0.18)] text-[rgba(255,235,235,0.96)] hover:bg-[rgba(255,90,90,0.28)]"
      : "border-[rgba(127,119,221,0.45)] bg-[rgba(127,119,221,0.2)] text-[rgba(255,255,255,0.92)] hover:bg-[rgba(127,119,221,0.3)]";

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center bg-[rgba(0,0,0,0.72)] p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={() => onResolve(false)}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="vg-confirm-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] rounded-xl border border-[rgba(255,255,255,0.12)] bg-[rgba(12,12,22,0.97)] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.55)] outline-none ring-1 ring-[rgba(127,119,221,0.12)]"
      >
        <h2
          id="vg-confirm-title"
          className="text-base font-semibold text-[rgba(255,255,255,0.92)]"
        >
          {title}
        </h2>
        {message ? (
          <p className="mt-2 text-sm leading-relaxed text-[rgba(255,255,255,0.55)]">{message}</p>
        ) : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => onResolve(false)}
            className="rounded-lg border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] px-4 py-2.5 text-sm font-semibold text-[rgba(255,255,255,0.82)] transition-colors duration-200 hover:border-[rgba(255,255,255,0.18)] hover:bg-[rgba(255,255,255,0.08)]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => onResolve(true)}
            className={`rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors duration-200 ${confirmClass}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
