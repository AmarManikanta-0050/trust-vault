import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

const ToastContext = createContext(null);

const VARIANT_STYLES = {
  emerald: {
    container:
      "border-emerald-400/35 bg-[#091A16]/95 text-emerald-100 shadow-[0_12px_32px_-8px_rgba(16,185,129,0.35)]",
    iconClass: "text-emerald-400",
    Icon: CheckCircle2,
  },
  rose: {
    container:
      "border-rose-400/35 bg-[#1B0D14]/95 text-rose-100 shadow-[0_12px_32px_-8px_rgba(244,63,94,0.3)]",
    iconClass: "text-rose-400",
    Icon: AlertCircle,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const counterRef = useRef(0);

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (input, defaultVariant = "emerald") => {
      const payload =
        typeof input === "string"
          ? { message: input, variant: defaultVariant }
          : input || {};
      const message = String(payload.message || "").trim();
      if (!message) return;

      const normalizedVariant =
        payload.variant === "rose" || payload.variant === "error"
          ? "rose"
          : "emerald";
      const durationMs =
        typeof payload.durationMs === "number" ? payload.durationMs : 4000;

      counterRef.current += 1;
      const id = `toast-${Date.now()}-${counterRef.current}`;

      setToasts((prev) => [
        ...prev.slice(-2),
        { id, message, variant: normalizedVariant },
      ]);

      if (durationMs > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-label="Notifications"
          className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:bottom-6 sm:right-6"
        >
          {toasts.map((toast) => {
            const style = VARIANT_STYLES[toast.variant] || VARIANT_STYLES.emerald;
            const Icon = style.Icon;
            return (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs font-medium backdrop-blur-xl transition ${style.container}`}
              >
                <Icon
                  aria-hidden="true"
                  className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconClass}`}
                />
                <p className="min-w-0 flex-1 break-words [overflow-wrap:anywhere] leading-relaxed">
                  {toast.message}
                </p>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return ctx;
}
