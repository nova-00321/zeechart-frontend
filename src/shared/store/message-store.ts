import { create } from 'zustand';

export type MessageLevel = 'info' | 'success' | 'warning' | 'error';

export interface AppMessage {
  id: number;
  level: MessageLevel;
  text: string;
  description?: string;
  /** The API path the message is about (`/auth/signin`), when it came from a request. */
  path?: string;
  /** The HTTP status of the answer, when it came from a request. */
  status?: number;
  at: number;
}

export interface MessageMeta {
  description?: string;
  path?: string;
  status?: number;
}

interface MessageState {
  messages: AppMessage[];
  add: (level: MessageLevel, text: string, meta?: MessageMeta) => void;
  clear: () => void;
}

const MAX_KEPT = 200;
/** A toast that says what the request that just failed already said is not kept twice. */
const REPEAT_MS = 2000;

let nextId = 1;

export const useMessageStore = create<MessageState>()((set, get) => ({
  messages: [],

  add: (level, text, meta = {}) => {
    const last = get().messages.at(-1);
    const repeat =
      last !== undefined &&
      last.level === level &&
      Date.now() - last.at < REPEAT_MS &&
      (last.text === text || last.text === meta.description);
    if (repeat) return;
    const item: AppMessage = { id: nextId++, level, text, at: Date.now(), ...meta };
    set((state) => ({ messages: [...state.messages, item].slice(-MAX_KEPT) }));
  },

  clear: () => set({ messages: [] }),
}));

/**
 * Every message the app tells, kept in order: what the toasts show, and what the API refused.
 * Read it with `useMessageStore`; write to it with `messages.info / success / warning / error`.
 */
export const messages = {
  info: (text: string, meta?: MessageMeta) => useMessageStore.getState().add('info', text, meta),
  success: (text: string, meta?: MessageMeta) =>
    useMessageStore.getState().add('success', text, meta),
  warning: (text: string, meta?: MessageMeta) =>
    useMessageStore.getState().add('warning', text, meta),
  error: (text: string, meta?: MessageMeta) => useMessageStore.getState().add('error', text, meta),
  clear: () => useMessageStore.getState().clear(),
};
