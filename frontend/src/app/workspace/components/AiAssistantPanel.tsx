import React from 'react';
import { Sparkles, X, Loader2, Send } from 'lucide-react';
import type { AssistantQuickAction, AssistantApplyMode } from '../studioTypes';

interface ChatMessage {
  role: 'user' | 'ai';
  text: string;
}

interface AiAssistantPanelProps {
  isDarkUi: boolean;
  isChatOpen: boolean;
  assistantAutoApply: boolean;
  setAssistantAutoApply: (value: boolean | ((prev: boolean) => boolean)) => void;
  assistantApplyMode: AssistantApplyMode;
  setAssistantApplyMode: (value: AssistantApplyMode | ((prev: AssistantApplyMode) => AssistantApplyMode)) => void;
  handleApplyLastAssistantDraft: () => void;
  assistantQuickActions: AssistantQuickAction[];
  handleAssistantQuickAction: (action: AssistantQuickAction) => void;
  isChatLoading: boolean;
  chatHistory: ChatMessage[];
  chatEndRef: React.RefObject<HTMLDivElement | null>;
  chatInput: string;
  setChatInput: (value: string | ((prev: string) => string)) => void;
  handleChatSubmit: (e: React.FormEvent) => Promise<void>;
  setIsChatOpen: (value: boolean | ((prev: boolean) => boolean)) => void;
  studioAssistantPositionClass: string;
  studioAssistantBottomClass: string;
  assistantPanelSizeClass: string;
}

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  isDarkUi,
  isChatOpen,
  assistantAutoApply,
  setAssistantAutoApply,
  assistantApplyMode,
  setAssistantApplyMode,
  handleApplyLastAssistantDraft,
  assistantQuickActions,
  handleAssistantQuickAction,
  isChatLoading,
  chatHistory,
  chatEndRef,
  chatInput,
  setChatInput,
  handleChatSubmit,
  setIsChatOpen,
  studioAssistantPositionClass,
  studioAssistantBottomClass,
  assistantPanelSizeClass,
}) => {
  if (!isChatOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={() => setIsChatOpen(false)} />
      <div
        className={`fixed z-50 flex flex-col gap-3 ${studioAssistantPositionClass} ${studioAssistantBottomClass}`}
      >
        <div className={`${assistantPanelSizeClass} rounded-2xl border flex flex-col overflow-hidden animate-in slide-in-from-bottom-10 fade-in duration-300 relative z-50 ring-1 ${
          isDarkUi
            ? 'bg-[color:var(--vf-surface)] backdrop-blur-sm border-[color:var(--vf-border)]/40 ring-[color:var(--vf-border)]/30 shadow-2xl shadow-black/60'
            : 'bg-white/95 border-white/70 ring-gray-200/80 shadow-2xl shadow-indigo-200/65'
      }`}>
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-3 flex items-center justify-between text-white relative overflow-hidden">
          <div className="flex items-center gap-2 font-bold text-sm relative z-10">
            <Sparkles size={16} className="text-yellow-300"/>
            Creative Assistant
          </div>
          <button
            onClick={() => setIsChatOpen(false)}
            className="hover:bg-white/20 p-1 rounded-full relative z-10"
            aria-label="Close assistant panel"
          >
            <X size={14}/>
          </button>
        </div>

        <div className={`px-3 py-2 border-b ${isDarkUi ? 'border-slate-700/70 bg-[color:var(--vf-surface-soft)]' : 'border-gray-200 bg-slate-50/70'}`}>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAssistantAutoApply((prev) => !prev)}
              className={`rounded-lg border px-2 py-1 text-xs font-bold transition-colors ${
                assistantAutoApply
                  ? isDarkUi
                      ? 'border-cyan-500/45 bg-cyan-500/12 text-cyan-200'
                      : 'border-cyan-300 bg-cyan-50 text-cyan-700'
                  : isDarkUi
                      ? 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)]'
                      : 'border-gray-200 bg-white text-gray-600'
              }`}
            >
              {assistantAutoApply ? 'Auto Apply On' : 'Auto Apply Off'}
            </button>
            <div className={`inline-flex rounded-lg border p-0.5 ${
              isDarkUi ? 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)]' : 'border-gray-200 bg-white'
            }`}>
              <button
                type="button"
                onClick={() => setAssistantApplyMode('append')}
                className={`rounded-md px-2 py-1 text-xs font-bold ${
                  assistantApplyMode === 'append'
                    ? 'bg-indigo-600 text-white'
                    : isDarkUi ? 'text-slate-300' : 'text-gray-600'
                }`}
              >
                Append
              </button>
              <button
                type="button"
                onClick={() => setAssistantApplyMode('replace')}
                className={`rounded-md px-2 py-1 text-xs font-bold ${
                  assistantApplyMode === 'replace'
                    ? 'bg-indigo-600 text-white'
                    : isDarkUi ? 'text-slate-300' : 'text-gray-600'
                }`}
              >
                Replace
              </button>
            </div>
            <button
              type="button"
              onClick={handleApplyLastAssistantDraft}
              className={`rounded-lg border px-2 py-1 text-xs font-bold transition-colors ${
                isDarkUi
                  ? 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text)] hover:border-indigo-500/45 hover:text-indigo-200'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-indigo-200 hover:text-indigo-700'
              }`}
            >
              Paste Last
            </button>
          </div>
        </div>

        <div className={`px-3 py-2 border-b ${isDarkUi ? 'border-slate-700/70 bg-[color:var(--vf-surface-soft)]' : 'border-gray-200 bg-white/70'}`}>
          <div className="flex flex-wrap gap-1.5">
            {assistantQuickActions.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => handleAssistantQuickAction(action)}
                disabled={isChatLoading}
                className={`rounded-full border px-2.5 py-1 text-xs font-bold transition-colors disabled:opacity-55 ${
                  isDarkUi
                    ? 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)]/80 text-[color:var(--vf-text)] hover:border-indigo-500/50 hover:text-indigo-200'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-indigo-200 hover:text-indigo-700'
                }`}
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>

        <div className={`flex-1 overflow-y-auto p-3 space-y-3 studio-scrollbar ${
          isDarkUi ? 'bg-[color:var(--vf-surface)] backdrop-blur-sm' : 'bg-slate-50/80'
        }`}>
          {chatHistory.map((msg, i) => (
            <div key={`chat-${i}-${msg.role}`} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div className={`max-w-[92%] p-2.5 rounded-2xl text-xs leading-relaxed shadow-sm ${
                msg.role === 'user'
                  ? 'bg-indigo-600 text-white rounded-br-none'
                  : isDarkUi
                      ? 'bg-[color:var(--vf-surface-soft)] border border-[color:var(--vf-border)]/40 text-[color:var(--vf-text)] rounded-bl-none'
                      : 'bg-white border border-gray-200 text-gray-700 rounded-bl-none'
              }`}>
                {msg.text}
              </div>
            </div>
          ))}
          {isChatLoading && (
            <div className="flex items-start">
              <div className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs ${
                isDarkUi
                  ? 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)]'
                  : 'border-gray-200 bg-white text-gray-500'
              }`}>
                <Loader2 size={12} className="animate-spin" />
                Thinking...
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>
        <form onSubmit={handleChatSubmit} className={`p-3 border-t flex gap-2 ${
          isDarkUi ? 'bg-[color:var(--vf-surface)] backdrop-blur-sm border-[color:var(--vf-border)]/40' : 'bg-white/95 border-gray-200'
        }`}>
          <input
            className={`flex-1 rounded-lg px-3 py-2 text-xs outline-none border ${
              isDarkUi
                ? 'bg-[color:var(--vf-surface-soft)] border-[color:var(--vf-border)]/40 text-[color:var(--vf-text)] placeholder:text-[color:var(--vf-text-muted)]'
                : 'bg-gray-50 border-gray-200 text-gray-800 placeholder:text-gray-400'
            }`}
            placeholder="Ask to write, rewrite, guide, or edit..."
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
          />
          <button
            disabled={isChatLoading}
            type="submit"
            className="p-2 min-h-[36px] min-w-[36px] bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-all duration-200 flex items-center justify-center active:scale-95"
          >
            {isChatLoading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14}/>}
          </button>
        </form>
      </div>
      </div>
    </>
  );
};
