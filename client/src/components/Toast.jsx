import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const pushToast = useCallback((t) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, type: "success", ...t }]);
    const ttl = t.durationMs ?? 4200;
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
    }, ttl);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const value = useMemo(
    () => ({ pushToast, dismissToast }),
    [pushToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed right-4 top-4 z-[100] flex max-w-sm flex-col gap-2"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => dismissToast(t.id)}
            className={`pointer-events-auto vg-toast-enter w-full rounded-[10px] border px-3 py-2.5 text-left text-sm text-[rgba(255,255,255,0.88)] backdrop-blur-md transition-opacity duration-200 hover:opacity-95 ${
              t.type === "error"
                ? "border-red-500/55 bg-[rgba(10,10,20,0.92)]"
                : "border-[rgba(93,202,165,0.45)] bg-[rgba(10,10,20,0.92)]"
            }`}
          >
            <span className="font-medium">{t.title}</span>
            {t.message ? (
              <p className="mt-0.5 text-xs text-[rgba(255,255,255,0.55)]">
                {t.message}
              </p>
            ) : null}
          </button>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
