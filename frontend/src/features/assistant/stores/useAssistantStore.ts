import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { AssistantApplyMode } from '@/app/workspace/studioTypes';

export interface ChatMessage {
  role: 'user' | 'ai';
  text: string;
}

export interface AssistantState {
  isChatOpen: boolean;
  chatInput: string;
  chatHistory: ChatMessage[];
  isChatLoading: boolean;
  assistantAutoApply: boolean;
  assistantApplyMode: AssistantApplyMode;
  lastAssistantDraft: string;

  setIsChatOpen: (isOpen: boolean | ((prev: boolean) => boolean)) => void;
  setChatInput: (input: string | ((prev: string) => string)) => void;
  setChatHistory: (history: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  setIsChatLoading: (isLoading: boolean | ((prev: boolean) => boolean)) => void;
  setAssistantAutoApply: (autoApply: boolean | ((prev: boolean) => boolean)) => void;
  setAssistantApplyMode: (mode: AssistantApplyMode | ((prev: AssistantApplyMode) => AssistantApplyMode)) => void;
  setLastAssistantDraft: (draft: string | ((prev: string) => string)) => void;
}

export const useAssistantStore = create<AssistantState>()(
  devtools(
    (set) => ({
  isChatOpen: false,
  chatInput: '',
  chatHistory: [
    { role: 'ai', text: "Hello! I'm your creative assistant. I can help you write, edit, or direct your video." }
  ],
  isChatLoading: false,
  assistantAutoApply: true,
  assistantApplyMode: 'append',
  lastAssistantDraft: '',

  setIsChatOpen: (isOpen) => set((state) => ({ isChatOpen: typeof isOpen === 'function' ? isOpen(state.isChatOpen) : isOpen })),
  setChatInput: (input) => set((state) => ({ chatInput: typeof input === 'function' ? input(state.chatInput) : input })),
  setChatHistory: (history) => set((state) => ({ chatHistory: typeof history === 'function' ? history(state.chatHistory) : history })),
  setIsChatLoading: (isLoading) => set((state) => ({ isChatLoading: typeof isLoading === 'function' ? isLoading(state.isChatLoading) : isLoading })),
  setAssistantAutoApply: (autoApply) => set((state) => ({ assistantAutoApply: typeof autoApply === 'function' ? autoApply(state.assistantAutoApply) : autoApply })),
  setAssistantApplyMode: (mode) => set((state) => ({ assistantApplyMode: typeof mode === 'function' ? mode(state.assistantApplyMode) : mode })),
  setLastAssistantDraft: (draft) => set((state) => ({ lastAssistantDraft: typeof draft === 'function' ? draft(state.lastAssistantDraft) : draft })),
    }),
    { name: 'AssistantStore' },
  ),
);
