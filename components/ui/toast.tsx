"use client";

import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { CloseIcon } from "@/components/icons/close-icon";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  InfoCircleIcon,
} from "@/components/icons/status-icons";

type ToastKind = "success" | "error" | "info";
type ToastItem = { id: number; kind: ToastKind; message: string };

/** Tiempo en pantalla antes de cerrarse solo. */
const DURATION_MS = 5000;
/** Máximo de toasts visibles a la vez (los más antiguos se descartan). */
const MAX_VISIBLE = 3;

const ToastContext = createContext<{
  show: (kind: ToastKind, message: string) => void;
} | null>(null);

/**
 * Avisos temporales para acciones que salieron bien (crear, editar, desactivar…).
 * Los errores de un formulario se muestran con <Alert> dentro del formulario.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((kind: ToastKind, message: string) => {
    nextId.current += 1;
    const id = nextId.current;
    setToasts((current) => [
      ...current.slice(-(MAX_VISIBLE - 1)),
      { id, kind, message },
    ]);
  }, []);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext value={value}>
      {children}
      {/* La región existe siempre para que los lectores de pantalla anuncien cada aviso. */}
      <div
        role="region"
        aria-label="Notificaciones"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:items-end print:hidden"
      >
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext>
  );
}

const ICONS = {
  success: CheckCircleIcon,
  error: AlertCircleIcon,
  info: InfoCircleIcon,
} as const;

// Clases completas y literales.
const ICON_COLOR: Record<ToastKind, string> = {
  success: "text-accent-ink",
  error: "text-danger",
  info: "text-accent-ink",
};

function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const Icon = ICONS[toast.kind];

  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <div className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-line bg-card py-2 pr-2 pl-4 text-sm text-fg shadow-lg transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none starting:translate-y-2 starting:opacity-0">
      <Icon className={`size-5 shrink-0 ${ICON_COLOR[toast.kind]}`} />
      <p className="min-w-0 flex-1 py-1.5">{toast.message}</p>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Cerrar notificación"
        className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
      >
        <CloseIcon className="size-4" />
      </button>
    </div>
  );
}

/** toast.success("Sucursal creada.") desde cualquier Client Component del panel. */
export function useToast() {
  const context = use(ToastContext);
  if (!context) {
    throw new Error("useToast debe usarse dentro de <ToastProvider>.");
  }
  const { show } = context;
  return useMemo(
    () => ({
      success: (message: string) => show("success", message),
      error: (message: string) => show("error", message),
      info: (message: string) => show("info", message),
    }),
    [show],
  );
}
