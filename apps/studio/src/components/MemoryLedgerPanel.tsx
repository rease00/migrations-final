import React, { useMemo, useState } from 'react';
import { useNavigation } from 'react-router';
import { ArrowRight, Lock, Plus, Trash2, Unlock } from 'lucide-react';
import { EmptyState } from '../ui/EmptyState';
import {
  ChapterMemorySummary,
  ChapterVersionSnapshot,
  MemoryEntry,
  MemoryEntryKind,
  ProjectMemoryLedger,
} from '../types';

export interface MemoryLedgerPanelProps {
  selectedChapterSummary: ChapterMemorySummary | null;
  selectedLedger: ProjectMemoryLedger;
  selectedChapterVersions: ChapterVersionSnapshot[];
  onAddMemoryEntry: (kind: MemoryEntryKind, sourceName: string, adaptedName: string) => void;
  onAddEmptyMemoryRow: (kind: MemoryEntryKind) => void;
  onUpdateMemoryRow: (kind: MemoryEntryKind, rowId: string, patch: Partial<MemoryEntry>) => void;
  onRemoveMemoryRow: (kind: MemoryEntryKind, rowId: string) => void;
  onRevertVersion: (version: ChapterVersionSnapshot) => void;
}

export const MemoryLedgerPanel: React.FC<MemoryLedgerPanelProps> = ({
  selectedChapterSummary,
  selectedLedger,
  selectedChapterVersions,
  onAddMemoryEntry,
  onAddEmptyMemoryRow,
  onUpdateMemoryRow,
  onRemoveMemoryRow,
  onRevertVersion,
}) => {
  const [memoryTab, setMemoryTab] = useState<MemoryEntryKind>('character');
  const [memoryFilter, setMemoryFilter] = useState('');
  const [memoryDraftSource, setMemoryDraftSource] = useState('');
  const [memoryDraftAdapted, setMemoryDraftAdapted] = useState('');

  const navigation = useNavigation();
  const isRouteLoading = navigation.state === 'loading';

  const filteredMemoryRows = useMemo(() => {
    const rows = memoryTab === 'character' ? (selectedLedger.characters || []) : (selectedLedger.places || []);
    const needle = memoryFilter.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      row.sourceName.toLowerCase().includes(needle) ||
      row.adaptedName.toLowerCase().includes(needle)
    );
  }, [memoryTab, memoryFilter, selectedLedger]);

  const addMemoryTagRow = (): void => {
    const sourceName = memoryDraftSource.trim();
    const adaptedName = memoryDraftAdapted.trim();
    if (!sourceName && !adaptedName) {
      onAddEmptyMemoryRow(memoryTab);
      return;
    }
    onAddMemoryEntry(memoryTab, sourceName, adaptedName);
    setMemoryDraftSource('');
    setMemoryDraftAdapted('');
  };

  return (
    <div className="space-y-4" aria-busy={isRouteLoading}>
      {/* Chapter Summary Section */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-600/70">Chapter Summary</h4>
        {selectedChapterSummary ? (
          <div className="space-y-2 text-xs text-gray-700">
            <p className="rounded-xl border border-indigo-100 bg-indigo-50/30 p-3 leading-relaxed shadow-sm">
              {selectedChapterSummary.summary || 'No summary generated yet.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-gray-50/50 p-2 border border-gray-100">
                <p className="text-xs font-bold text-gray-500 mb-1 uppercase">Characters</p>
                <p className="text-xs text-gray-700 leading-tight">
                  {selectedChapterSummary.newCharacters.length > 0 ? selectedChapterSummary.newCharacters.join(', ') : 'None'}
                </p>
              </div>
              <div className="rounded-lg bg-gray-50/50 p-2 border border-gray-100">
                <p className="text-xs font-bold text-gray-500 mb-1 uppercase">Places</p>
                <p className="text-xs text-gray-700 leading-tight">
                  {selectedChapterSummary.newPlaces.length > 0 ? selectedChapterSummary.newPlaces.join(', ') : 'None'}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-3 py-4 text-center text-xs text-gray-400">
            Run adaptation to generate chapter summary.
          </p>
        )}
      </div>

      {/* Memory Ledger Section */}
      <div className="pt-2 border-t border-gray-100">
        <div className="mb-3 flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-600/70">Memory Ledger</h4>
          <div className="flex bg-gray-100 rounded-full p-0.5">
            <button
              onClick={() => setMemoryTab('character')}
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold transition-all ${
                memoryTab === 'character' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Chars
            </button>
            <button
              onClick={() => setMemoryTab('place')}
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold transition-all ${
                memoryTab === 'place' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Places
            </button>
          </div>
        </div>
        
        <div className="mb-3 space-y-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-indigo-100 bg-indigo-50/20 p-2 shadow-inner">
            <input
              value={memoryDraftSource}
              onChange={(e) => setMemoryDraftSource(e.target.value)}
              placeholder="Source..."
              className="min-w-0 flex-1 bg-transparent px-1 text-xs font-medium outline-none placeholder:text-gray-400"
            />
            <ArrowRight size={10} className="text-indigo-300" />
            <input
              value={memoryDraftAdapted}
              onChange={(e) => setMemoryDraftAdapted(e.target.value)}
              placeholder="Adapted..."
              className="min-w-0 flex-1 bg-transparent px-1 text-xs font-bold text-indigo-600 outline-none placeholder:text-gray-400"
            />
            <button
              onClick={addMemoryTagRow}
              title="Add memory tag"
              aria-label="Add memory tag"
              className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
            >
              <Plus size={14} />
            </button>
          </div>
          <input 
            value={memoryFilter} 
            onChange={(e) => setMemoryFilter(e.target.value)} 
            placeholder="Filter recordings..." 
            className="w-full rounded-lg border border-gray-100 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-200 transition-colors" 
          />
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-1">
          {filteredMemoryRows.length === 0 && (
            <EmptyState
              icon={<ArrowRight aria-hidden="true" size={20} />}
              title={memoryFilter ? `No ${memoryTab} matches` : `No ${memoryTab} tags yet`}
              description={
                memoryFilter
                  ? 'Try clearing the filter to see all tags.'
                  : 'Add a source-to-adapted name mapping to keep this character/place consistent across chapters.'
              }
              className="py-6"
            />
          )}
          {filteredMemoryRows.map((row) => (
            <div
              key={row.id}
              className="group relative rounded-xl border border-gray-100 bg-white p-2 shadow-sm transition-all hover:border-indigo-200 hover:shadow-md"
            >
              <div className="flex items-center gap-2">
                <input
                  value={row.sourceName}
                  onChange={(e) => onUpdateMemoryRow(memoryTab, row.id, { sourceName: e.target.value })}
                  title="Source name"
                  aria-label="Source name"
                  className="min-w-0 flex-1 bg-transparent text-xs font-medium text-gray-600 outline-none"
                />
                <ArrowRight size={10} className="text-gray-300" />
                <input
                  value={row.adaptedName}
                  onChange={(e) => onUpdateMemoryRow(memoryTab, row.id, { adaptedName: e.target.value })}
                  title="Adapted name"
                  aria-label="Adapted name"
                  className="min-w-0 flex-1 bg-transparent text-xs font-bold text-indigo-700 outline-none"
                />
              </div>
              <div className="mt-2 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => onUpdateMemoryRow(memoryTab, row.id, { locked: !row.locked })}
                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold transition-colors ${
                    row.locked ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-50 text-gray-500'
                  }`}
                >
                  {row.locked ? <Lock size={9} /> : <Unlock size={9} />}
                  {row.locked ? 'Locked' : 'Open'}
                </button>
                <button
                  onClick={() => onRemoveMemoryRow(memoryTab, row.id)}
                  title="Remove memory tag"
                  aria-label="Remove memory tag"
                  className="rounded-full bg-red-50 p-1 text-red-500 hover:bg-red-100 transition-colors"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Version History Section */}
      <div className="pt-2 border-t border-gray-100">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-indigo-600/70">Version History</h4>
        <div className="max-h-40 overflow-y-auto custom-scrollbar space-y-1.5 pr-1">
          {selectedChapterVersions.length === 0 && (
            <EmptyState
              icon={<ArrowRight aria-hidden="true" size={20} />}
              title="No snapshots yet"
              description="Saved versions of this chapter will appear here so you can revert if needed."
              className="py-6"
            />
          )}
          {selectedChapterVersions.slice(0, 10).map((row) => (
            <div
              key={row.id}
              className="rounded-lg border border-gray-100 bg-gray-50/50 p-2 transition-colors hover:bg-gray-100"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-gray-700">{row.label}</p>
                  <p className="text-xs text-gray-400">{new Date(row.timestamp).toLocaleTimeString()}</p>
                </div>
                <button
                  onClick={() => onRevertVersion(row)}
                  className="rounded-full bg-indigo-50 px-2 py-1 text-xs font-bold text-indigo-600 hover:bg-indigo-100 transition-colors"
                >
                  Revert
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
