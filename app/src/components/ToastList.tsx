import { CheckCircle2, ExternalLink, Info, X, XCircle } from "lucide-react";
import { solscanTxUrl } from "../lib/constants";
import type { ToastItem } from "../types/callout";

interface ToastListProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastList({ toasts, onDismiss }: ToastListProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2"
    >
      {toasts.map((t) => {
        const toneClasses =
          t.tone === "success"
            ? "border-emerald-500/40 bg-emerald-950/95 text-emerald-100"
            : t.tone === "error"
              ? "border-rose-500/40 bg-rose-950/95 text-rose-100"
              : "border-sky-500/40 bg-slate-900/95 text-slate-100";

        return (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={`flex items-start gap-3 rounded-xl border p-3.5 shadow-2xl backdrop-blur ${toneClasses}`}
          >
            {t.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
            ) : t.tone === "error" ? (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
            ) : (
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" aria-hidden="true" />
            )}

            <div className="min-w-0 flex-1 text-xs">
              <p className="font-bold">{t.title}</p>
              {t.detail && <p className="mt-0.5 opacity-90">{t.detail}</p>}
              {t.txSignature && (
                <a
                  href={solscanTxUrl(t.txSignature)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] font-semibold underline underline-offset-2"
                >
                  View on Solscan
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg opacity-75 hover:bg-white/10 hover:opacity-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
