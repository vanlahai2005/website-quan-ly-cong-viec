import { RotateCcw, X } from 'lucide-react';

export interface ToastState {
  id: string;
  message: string;
  onUndo?: () => void | Promise<void>;
}

interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-900 dark:bg-slate-800 text-white shadow-lg border border-slate-700/60 max-w-sm text-sm"
    >
      <span className="flex-1 leading-snug">{toast.message}</span>
      {toast.onUndo && (
        <button
          type="button"
          onClick={() => {
            void toast.onUndo?.();
            onDismiss();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-500 hover:bg-blue-600 text-white text-xs font-semibold shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Hoàn tác
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Đóng thông báo"
        className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
