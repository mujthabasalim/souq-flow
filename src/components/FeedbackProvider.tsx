"use client";

import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";

type ToastType = "success" | "error" | "warning" | "info";

type Toast = {
  id: string;
  message: string;
  type: ToastType;
};

type ConfirmOptions = {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "warning" | "default";
};

type FeedbackContextValue = {
  toast: (message: string, type?: ToastType) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
};

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error("useFeedback must be used within FeedbackProvider");
  }
  return ctx;
}

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const handleWheel = () => {
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && active.type === "number") {
        active.blur();
      }
    };
    window.addEventListener("wheel", handleWheel, { passive: true });
    return () => window.removeEventListener("wheel", handleWheel);
  }, []);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (val: boolean) => void;
  } | null>(null);

  const toast = useCallback((message: string, type: ToastType = "info") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  function handleConfirmClose(result: boolean) {
    if (confirmState) {
      confirmState.resolve(result);
      setConfirmState(null);
    }
  }

  const icons: Record<ToastType, React.ReactNode> = {
    success: (
      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
    ),
    error: (
      <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
    ),
    warning: (
      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
    ),
    info: (
      <Info className="w-4 h-4 text-[#0f5c4d] dark:text-[#2ca58d] shrink-0" />
    ),
  };

  const styles: Record<ToastType, string> = {
    success:
      "bg-emerald-50/95 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-800/70 text-emerald-950 dark:text-emerald-100",
    error:
      "bg-red-50/95 dark:bg-red-950/90 border-red-200 dark:border-red-800/70 text-red-950 dark:text-red-100",
    warning:
      "bg-amber-50/95 dark:bg-amber-950/90 border-amber-200 dark:border-amber-800/70 text-amber-950 dark:text-amber-100",
    info: "bg-white/95 dark:bg-[#161a18]/95 border-[#e3dfd5] dark:border-[#2a302c] text-[#161917] dark:text-[#f2efe9]",
  };

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}

      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-[100] flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none print:hidden">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border backdrop-blur-md shadow-lg text-sm font-medium transition-all ${styles[t.type]}`}
          >
            {icons[t.type]}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              onClick={() =>
                setToasts((prev) => prev.filter((x) => x.id !== t.id))
              }
              aria-label="Dismiss notification"
              className="text-[#5d6560] dark:text-[#98a09b] hover:text-[#161917] dark:hover:text-[#f2efe9] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Confirm Dialog Modal */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
          onClick={() => handleConfirmClose(false)}
        >
          <div
            className="bg-white dark:bg-[#161a18] border border-[#e3dfd5] dark:border-[#2a302c] rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={`p-2.5 rounded-xl shrink-0 ${
                  confirmState.options.variant === "danger"
                    ? "bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400"
                    : "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400"
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-[#161917] dark:text-[#f2efe9] text-base">
                  {confirmState.options.title}
                </h3>
                <p className="text-sm text-[#5d6560] dark:text-[#98a09b] mt-1 leading-relaxed">
                  {confirmState.options.message}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => handleConfirmClose(false)}
                className="px-4 py-2 rounded-lg border border-[#e3dfd5] dark:border-[#2a302c] text-sm font-medium text-[#161917] dark:text-[#f2efe9] hover:bg-[#efece4] dark:hover:bg-[#1e2320] transition-colors"
              >
                {confirmState.options.cancelText || "Cancel"}
              </button>
              <button
                onClick={() => handleConfirmClose(true)}
                className={`px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors ${
                  confirmState.options.variant === "danger"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] dark:text-[#0e1110]"
                }`}
              >
                {confirmState.options.confirmText || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}
