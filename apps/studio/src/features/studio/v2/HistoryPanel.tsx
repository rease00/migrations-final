
import { useState } from "react";
import { useNavigation } from "react-router";
import { History, Download, Trash2, Copy, Check } from "lucide-react";
import { EmptyState } from "@/ui/EmptyState";
import { TtsStorageNotice } from "@/features/studio/components/TtsStorageNotice";

export interface HistoryItem {
  id: string;
  text: string;
  voiceName: string;
  timestamp: string;
  duration: string;
  audioUrl: string;
}

interface HistoryPanelProps {
  items: HistoryItem[];
  onPlayItem: (item: HistoryItem) => void;
  onDeleteItem: (id: string) => void;
}

export function HistoryPanel({
  items,
  onPlayItem,
  onDeleteItem,
}: HistoryPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const navigation = useNavigation();
  const isRouteLoading = navigation.state === "loading";

  const handleCopy = (item: HistoryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(item.text);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDownload = (item: HistoryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const a = document.createElement("a");
    a.href = item.audioUrl;
    a.download = `run-${item.id}.mp3`;
    a.click();
  };

  return (
    <div
      className="flex h-full flex-col p-4 gap-4 overflow-y-auto"
      aria-busy={isRouteLoading}
    >
      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vf-color-text-muted)] flex items-center gap-1.5">
        <History className="h-4 w-4 text-[var(--aurora-2)]" aria-hidden="true" />
        Generation History
      </h3>

      <TtsStorageNotice variant="inline" />

      <div className="flex-1 space-y-2">
        {items.length === 0 ? (
          <EmptyState
            icon={<History className="h-8 w-8" aria-hidden="true" />}
            title="No generations yet"
            description="Your audio syntheses will be captured here for easy retrieval."
            className="py-10"
          />
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              onClick={() => onPlayItem(item)}
              className="group relative flex flex-col gap-2 rounded-xl bg-white/5 border border-white/5 p-3 text-left transition-all hover:bg-white/10 hover:border-white/10 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--vf-color-text)] truncate max-w-[170px]">
                  {item.text}
                </span>
                <span className="text-xs bg-[var(--aurora-2)]/10 text-[var(--aurora-2)] px-1.5 py-0.5 rounded font-mono shrink-0">
                  {item.duration}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--vf-color-text-muted)] mt-1">
                <span className="opacity-80">Voice: {item.voiceName}</span>
                <span className="opacity-60">{item.timestamp}</span>
              </div>

              <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-white/3 mt-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={(e) => handleCopy(item, e)}
                  className="rounded p-1.5 text-[var(--vf-color-text-muted)] hover:text-white transition-all hover:bg-white/5"
                  title="Copy text"
                >
                  {copiedId === item.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDownload(item, e)}
                  className="rounded p-1.5 text-[var(--vf-color-text-muted)] hover:text-white transition-all hover:bg-white/5"
                  title="Download MP3"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteItem(item.id);
                  }}
                  className="rounded p-1.5 text-[var(--vf-color-text-muted)] hover:text-rose-400 transition-all hover:bg-white/5"
                  title="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
