import { create } from 'zustand';
import { messages } from './message-store';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: number;
  variant: ToastVariant;
  title: string;
  description?: string;
  action?: ToastAction;
  duration: number;
  open: boolean;
}

interface ToastOptions {
  description?: string;
  action?: ToastAction;
  duration?: number;
}

interface ToastState {
  toasts: ToastItem[];
  show: (variant: ToastVariant, title: string, options?: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const MAX_VISIBLE = 4;
const EXIT_MS = 200;

const DEFAULT_DURATION: Record<ToastVariant, number> = {
  success: 4000,
  info: 5000,
  warning: 6000,
  error: 8000,
};

let nextId = 1;

export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],

  show: (variant, title, options = {}) => {
    const id = nextId++;
    const item: ToastItem = {
      id,
      variant,
      title,
      description: options.description,
      action: options.action,
      duration: options.duration ?? DEFAULT_DURATION[variant],
      open: true,
    };
    set((state) => ({ toasts: [...state.toasts, item].slice(-MAX_VISIBLE) }));
    return id;
  },

  dismiss: (id) => {
    if (!get().toasts.some((item) => item.id === id && item.open)) return;
    set((state) => ({
      toasts: state.toasts.map((item) => (item.id === id ? { ...item, open: false } : item)),
    }));
    window.setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) }));
    }, EXIT_MS);
  },
}));

/**
 * Error descriptions not to show for a moment, because something else says them already: a save
 * refused for a conflict is told by the conflict dialog, not again by the screen that made it.
 */
const muted = new Map<string, number>();
export function muteErrorsSaying(description: string, ms = 3000) {
  muted.set(description, Date.now() + ms);
}
const isMuted = (variant: ToastVariant, options?: ToastOptions) => {
  const until =
    variant === 'error' && options?.description ? muted.get(options.description) : undefined;
  return until !== undefined && until > Date.now();
};

const show = (variant: ToastVariant) => (title: string, options?: ToastOptions) => {
  // Every toast is also kept in the message store, shown or not.
  messages[variant](title, { description: options?.description });
  return isMuted(variant, options) ? -1 : useToastStore.getState().show(variant, title, options);
};

export const toast = {
  success: show('success'),
  error: show('error'),
  warning: show('warning'),
  info: show('info'),
  dismiss: (id: number) => useToastStore.getState().dismiss(id),
};
