import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigation } from 'react-router'
import { motion, AnimatePresence } from 'motion/react'
import {
  Clock, Search, Download, Trash2, Copy, RefreshCw, ChevronDown, ChevronUp,
  Filter, X, Music, Play, Square, AlertCircle, CheckCircle, Loader2,
  Share2
} from 'lucide-react'
import { useUser } from '@/contexts/UserContext'
import type { HistoryItem } from '@/types'
import { EmptyState } from '@/ui/EmptyState'

const MAX_PREVIEW_CHARS = 80
const ITEMS_PER_PAGE = 50

type EngineFilter = 'all' | 'VECTOR' | 'PRIME'
type StatusFilter = 'all' | 'completed' | 'failed'
type DateFilter = 'today' | '7d' | '30d' | 'all'

function formatTimestamp(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 7) return `${diffDays}d ago`
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined })
}

function isWithinDateRange(ts: number, filter: DateFilter): boolean {
  if (filter === 'all') return true
  const now = Date.now()
  const day = 86400000
  switch (filter) {
    case 'today': return now - ts < day
    case '7d': return now - ts < 7 * day
    case '30d': return now - ts < 30 * day
    default: return true
  }
}

const statusConfig: Record<string, { icon: typeof CheckCircle; color: string; label: string }> = {
  completed: { icon: CheckCircle, color: 'text-emerald-400', label: 'Completed' },
  failed: { icon: AlertCircle, color: 'text-red-400', label: 'Failed' },
  cancelled: { icon: X, color: 'text-zinc-400', label: 'Cancelled' },
}

function AudioPlayer({ url }: { url: string }) {
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const toggle = useCallback(() => {
    if (!audioRef.current) {
      const audio = new Audio(url)
      audioRef.current = audio
      audio.ontimeupdate = () => {
        setProgress(audio.currentTime / Math.min(audio.duration, 30))
        if (audio.currentTime >= 30) {
          audio.pause()
          setPlaying(false)
        }
      }
      audio.onended = () => setPlaying(false)
      audio.play().catch(() => setPlaying(false))
      setPlaying(true)
    } else if (audioRef.current.paused) {
      audioRef.current.play().catch(() => setPlaying(false))
      setPlaying(true)
    } else {
      audioRef.current.pause()
      setPlaying(false)
    }
  }, [url])

  useEffect(() => () => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
  }, [])

  return (
    <button
      onClick={toggle}
      className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-violet-500/10 hover:bg-violet-500/20 text-violet-300 text-xs transition-colors"
    >
      {playing ? <Square size={14} /> : <Play size={14} />}
      <span className="w-16 h-1 bg-zinc-700 rounded-full overflow-hidden">
        <span className="block h-full bg-violet-400 rounded-full transition-all" style={{ width: `${progress * 100}%` }} />
      </span>
      <span className="text-xs text-zinc-400">30s</span>
    </button>
  )
}

function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(() => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }).catch(() => {})
  }, [text])
  return (
    <button
      onClick={copy}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800/50 hover:bg-zinc-700/50 text-zinc-400 hover:text-zinc-200 text-xs transition-colors"
      title={label}
    >
      <Copy size={12} />
      {copied ? 'Copied!' : label || 'Copy'}
    </button>
  )
}

function DownloadButton({ url, label }: { url?: string; label?: string }) {
  const download = useCallback(() => {
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = label || 'audio.mp3'
    a.click()
  }, [url, label])

  if (!url) return null
  return (
    <button
      onClick={download}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800/50 hover:bg-zinc-700/50 text-zinc-400 hover:text-zinc-200 text-xs transition-colors"
    >
      <Download size={12} />
      {label || 'Download'}
    </button>
  )
}

export default function HistoryPage() {
  const { history, loadHistory, clearHistory, user } = useUser()
  const navigation = useNavigation()
  const isRouteLoading = navigation.state === 'loading'
  const [displayCount, setDisplayCount] = useState(ITEMS_PER_PAGE)
  const [searchQuery, setSearchQuery] = useState('')
  const [engineFilter, setEngineFilter] = useState<EngineFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const retryLoad = useCallback(() => {
    setLoadError(null)
    setIsLoading(true)
    setReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoadError(null)
    loadHistory(200)
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load history.')
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [loadHistory, reloadKey])

  const filtered = useMemo(() => {
    if (!Array.isArray(history)) return []
    return history.filter((item) => {
      if (!isWithinDateRange(item.timestamp, dateFilter)) return false
      if (engineFilter !== 'all' && item.engine !== engineFilter) return false
      if (statusFilter !== 'all') {
        const st = String(item.status || 'completed').toLowerCase()
        if (statusFilter === 'completed' && st !== 'completed') return false
        if (statusFilter === 'failed' && !['failed', 'cancelled'].includes(st)) return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const textMatch = item.text.toLowerCase().includes(q)
        const voiceMatch = item.voiceName.toLowerCase().includes(q)
        const idMatch = item.id?.toLowerCase().includes(q)
        if (!textMatch && !voiceMatch && !idMatch) return false
      }
      return true
    })
  }, [history, searchQuery, engineFilter, statusFilter, dateFilter])

  const displayed = useMemo(() => filtered.slice(0, displayCount), [filtered, displayCount])
  const hasMore = displayCount < filtered.length
  const activeFilterCount = [engineFilter !== 'all', statusFilter !== 'all', dateFilter !== 'all', searchQuery.length > 0].filter(Boolean).length

  const handleClearAll = useCallback(async () => {
    await clearHistory()
    setShowClearConfirm(false)
  }, [clearHistory])

  const handleDeleteItem = useCallback(async (itemId: string) => {
    try {
      const { authFetch } = await import('@services/authHttpClient')
      await authFetch(`/api/v1/account/generation-history/${encodeURIComponent(itemId)}`, { method: 'DELETE' }, { requireAuth: true })
      await loadHistory(200)
    } catch {
      await loadHistory(200)
    }
  }, [loadHistory])

  const handleCopyId = useCallback((id: string) => {
    navigator.clipboard.writeText(id).catch(() => {})
  }, [])

  const handleShareDrive = useCallback((item: HistoryItem) => {
    const params = new URLSearchParams({
      text: item.text,
      ...(item.voiceName ? { voice: item.voiceName } : {}),
      ...(item.engine ? { engine: item.engine } : {}),
    })
    window.open(`https://drive.google.com/drive?${params.toString()}`, '_blank', 'noopener')
  }, [])

  const handleRegenerate = useCallback((item: HistoryItem) => {
    const params = new URLSearchParams({
      text: item.text,
      ...(item.voiceId ? { voiceId: item.voiceId } : {}),
      ...(item.voiceName ? { voiceName: item.voiceName } : {}),
    })
    window.location.href = `/app/studio?${params.toString()}`
  }, [])

  if (isLoading) {
    return (
      <div
        className="min-h-[100dvh] bg-[color:var(--vf-color-bg)] flex items-center justify-center"
        role="status"
        aria-live="polite"
        aria-label="Loading history"
      >
        <div className="flex flex-col items-center gap-3">
          <Loader2 aria-hidden="true" size={28} className="text-violet-400 animate-spin" />
          <span className="text-[color:var(--vf-color-text-muted)] text-sm">Loading history...</span>
        </div>
      </div>
    );
  }

  if (isRouteLoading && !loadError) {
    return (
      <div
        className="min-h-[100dvh] bg-[color:var(--vf-color-bg)] flex items-center justify-center"
        role="status"
        aria-live="polite"
        aria-label="Loading next page"
      >
        <div className="flex flex-col items-center gap-3">
          <Loader2 aria-hidden="true" size={28} className="text-violet-400 animate-spin" />
          <span className="text-[color:var(--vf-color-text-muted)] text-sm">Loading…</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        className="min-h-[100dvh] bg-[color:var(--vf-color-bg)] flex items-center justify-center p-6"
        role="alert"
        aria-live="assertive"
      >
        <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
          <div className="h-12 w-12 rounded-full bg-rose-500/15 flex items-center justify-center">
            <AlertCircle aria-hidden="true" className="h-6 w-6 text-rose-300" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-rose-100">Couldn't load history</h2>
            <p className="mt-1 text-sm text-rose-200/80">{loadError}</p>
          </div>
          <button
            type="button"
            onClick={retryLoad}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-400/10 px-4 py-2 text-sm font-semibold text-rose-100 transition hover:bg-rose-400/20"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Try again
          </button>
        </div>
      </div>
    )
  }

  const totalItems = Array.isArray(history) ? history.length : 0
  const completedCount = Array.isArray(history) ? history.filter((h) => String(h.status || 'completed').toLowerCase() === 'completed').length : 0
  const failedCount = Array.isArray(history) ? history.filter((h) => String(h.status || '').toLowerCase() === 'failed').length : 0

  return (
    <div className="min-h-[100dvh] bg-transparent text-[color:var(--vf-color-text)] p-4 sm:p-6 max-w-6xl mx-auto">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <div className="flex items-center justify-between mb-5">
          <div>
            <h1 className="text-lg sm:text-xl font-semibold text-[color:var(--vf-color-text)] flex items-center gap-2">
              <Clock size={20} className="text-violet-400" />
              Generation History
            </h1>
            <p className="text-xs text-[color:var(--vf-color-text-muted)] mt-0.5">
              {totalItems} total{totalItems > 0 && ` · ${completedCount} completed${failedCount > 0 ? ` · ${failedCount} failed` : ''}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setShowFilters(!showFilters) }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors ${
                showFilters || activeFilterCount > 0
                  ? 'bg-violet-500/15 text-violet-300 border border-violet-500/20'
                  : 'bg-zinc-800/50 text-zinc-400 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <Filter size={13} />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-0.5 w-4 h-4 rounded-full bg-violet-500 text-xs text-white flex items-center justify-center font-medium">
                  {activeFilterCount}
                </span>
              )}
            </button>
            {totalItems > 0 && (
              <button
                onClick={() => setShowClearConfirm(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs transition-colors border border-red-500/10"
              >
                <Trash2 size={13} />
                Clear
              </button>
            )}
          </div>
        </div>

        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="mb-4 p-3 rounded-lg bg-[color:var(--vf-color-surface)] border border-[color:var(--vf-color-border)] space-y-3">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by text, voice, or ID..."
                    className="w-full pl-9 pr-8 py-2 bg-[color:var(--vf-color-surface-2)]/50 border border-[color:var(--vf-color-border)] rounded-lg text-sm text-[color:var(--vf-color-text)] placeholder-zinc-500 focus:outline-none focus:border-[color:var(--vf-accent-primary)]/45 transition-colors"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300">
                      <X size={14} />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs uppercase tracking-wider text-zinc-500 mr-1">Engine</span>
                    {(['all', 'VECTOR', 'PRIME'] as EngineFilter[]).map((opt) => (
                      <button
                        key={opt}
                        onClick={() => setEngineFilter(opt)}
                        className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                          engineFilter === opt
                            ? opt === 'VECTOR' ? 'bg-blue-500/20 text-blue-300' : opt === 'PRIME' ? 'bg-purple-500/20 text-purple-300' : 'bg-violet-500/20 text-violet-300'
                            : 'bg-zinc-800/50 text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        {opt === 'all' ? 'All' : opt}
                      </button>
                    ))}
                  </div>
                  <div className="w-px h-6 bg-zinc-700/50 self-center" />
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs uppercase tracking-wider text-zinc-500 mr-1">Status</span>
                    {(['all', 'completed', 'failed'] as StatusFilter[]).map((opt) => (
                      <button
                        key={opt}
                        onClick={() => setStatusFilter(opt)}
                        className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                          statusFilter === opt
                            ? opt === 'completed' ? 'bg-emerald-500/20 text-emerald-300' : opt === 'failed' ? 'bg-red-500/20 text-red-300' : 'bg-violet-500/20 text-violet-300'
                            : 'bg-zinc-800/50 text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        {opt === 'all' ? 'All' : opt.charAt(0).toUpperCase() + opt.slice(1)}
                      </button>
                    ))}
                  </div>
                  <div className="w-px h-6 bg-zinc-700/50 self-center" />
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs uppercase tracking-wider text-zinc-500 mr-1">Date</span>
                    {(['today', '7d', '30d', 'all'] as DateFilter[]).map((opt) => (
                      <button
                        key={opt}
                        onClick={() => setDateFilter(opt)}
                        className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                          dateFilter === opt
                            ? 'bg-violet-500/20 text-violet-300'
                            : 'bg-zinc-800/50 text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        {opt === 'all' ? 'All' : opt === 'today' ? 'Today' : opt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Music aria-hidden="true" />}
            title={
              searchQuery || engineFilter !== 'all' || statusFilter !== 'all' || dateFilter !== 'all'
                ? 'No results match your filters'
                : 'No generation history yet'
            }
            description={
              searchQuery || engineFilter !== 'all' || statusFilter !== 'all' || dateFilter !== 'all'
                ? 'Try clearing search terms or adjusting filters.'
                : 'Generate audio from Studio or your novels and your history will appear here.'
            }
            {...(searchQuery || engineFilter !== 'all' || statusFilter !== 'all' || dateFilter !== 'all'
              ? {
                  action: (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('')
                        setEngineFilter('all')
                        setStatusFilter('all')
                        setDateFilter('all')
                      }}
                      className="inline-flex items-center gap-2 rounded-lg border border-violet-400/40 bg-violet-400/10 px-3 py-1.5 text-xs font-semibold text-violet-200 transition hover:bg-violet-400/20"
                    >
                      Clear filters
                    </button>
                  ),
                }
              : {
                  action: (
                    <a
                      href="/app/studio"
                      className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                    >
                      Open Studio
                    </a>
                  ),
                })}
            className="py-12"
          />
        ) : (
          <>
            <div className="space-y-2">
              <AnimatePresence mode="popLayout">
                {displayed.map((item) => {
                  const isExpanded = expandedId === item.id
                  const statusInfo = (statusConfig[String(item.status || 'completed').toLowerCase()] || statusConfig.completed)!
                  const StatusIcon = statusInfo.icon

                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.2 }}
                      className="bg-[color:var(--vf-color-surface)] border border-[color:var(--vf-color-border)] rounded-lg overflow-hidden hover:border-[color:var(--vf-accent-primary)]/30 transition-colors"
                    >
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        className="w-full text-left p-3 sm:p-3.5"
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              {item.engine && (
                                <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                                  item.engine === 'VECTOR'
                                    ? 'bg-blue-500/15 text-blue-300'
                                    : 'bg-purple-500/15 text-purple-300'
                                }`}>
                                  {item.engine}
                                </span>
                              )}
                              <StatusIcon size={12} className={statusInfo!.color} />
                              <span className="text-xs text-zinc-500 truncate">{item.voiceName}</span>
                            </div>
                            <p className="text-sm text-zinc-300 leading-relaxed line-clamp-1">
                              {item.text.length > MAX_PREVIEW_CHARS
                                ? item.text.slice(0, MAX_PREVIEW_CHARS) + '...'
                                : item.text}
                            </p>
                            <div className="flex items-center gap-3 mt-1.5">
                              <span className="text-xs text-zinc-600">{formatTimestamp(item.timestamp)}</span>
                              {item.chars != null && (
                                <span className="text-xs text-zinc-600">{item.chars.toLocaleString()} chars</span>
                              )}
                              {item.duration && (
                                <span className="text-xs text-zinc-600">{item.duration}</span>
                              )}
                            </div>
                          </div>
                          <div className="flex-shrink-0 mt-0.5">
                            {isExpanded
                              ? <ChevronUp size={16} className="text-zinc-500" />
                              : <ChevronDown size={16} className="text-zinc-500" />
                            }
                          </div>
                        </div>
                      </button>

                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="px-3 sm:px-3.5 pb-3 sm:pb-3.5 border-t border-[#1e1e2a] pt-3 space-y-3">
                              <div className="bg-zinc-800/30 rounded-lg p-3">
                                <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
                                  {item.text}
                                </p>
                              </div>

                              {item.audioUrl && <AudioPlayer url={item.audioUrl} />}

                              {item.complianceMetadata && (
                                <div className="flex flex-wrap gap-2">
                                  {item.complianceMetadata.invisibleWatermarkApplied && (
                                    <span className="text-xs text-zinc-500 flex items-center gap-1">
                                      <CheckCircle size={10} className="text-emerald-500" /> Watermarked
                                    </span>
                                  )}
                                  {item.complianceMetadata.audioScrubbedForLiability && (
                                    <span className="text-xs text-zinc-500 flex items-center gap-1">
                                      <CheckCircle size={10} className="text-emerald-500" /> Scrubbed
                                    </span>
                                  )}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-1.5">
                                <DownloadButton {...(item.audioUrl ? { url: item.audioUrl } : {})} label="WAV" />
                                <DownloadButton {...(item.audioUrl ? { url: item.audioUrl?.replace(/\.wav$/, '.mp3') } : {})} label="MP3" />
                                <button
                                  onClick={() => handleShareDrive(item)}
                                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800/50 hover:bg-zinc-700/50 text-zinc-400 hover:text-zinc-200 text-xs transition-colors"
                                >
                                  <Share2 size={12} />
                                  Drive
                                </button>
                                <CopyButton text={item.id} label="Copy ID" />
                                <button
                                  onClick={() => handleRegenerate(item)}
                                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800/50 hover:bg-zinc-700/50 text-zinc-400 hover:text-zinc-200 text-xs transition-colors"
                                >
                                  <RefreshCw size={12} />
                                  Regenerate
                                </button>
                                <button
                                  onClick={() => handleDeleteItem(item.id)}
                                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs transition-colors"
                                >
                                  <Trash2 size={12} />
                                  Delete
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>

            {hasMore && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="mt-4 flex justify-center"
              >
                <button
                  onClick={() => setDisplayCount((prev) => prev + ITEMS_PER_PAGE)}
                  className="px-6 py-2.5 rounded-lg bg-zinc-800/50 hover:bg-zinc-700/50 text-zinc-400 hover:text-zinc-200 text-sm transition-colors border border-zinc-700/30 hover:border-zinc-600/30"
                >
                  Load more ({filtered.length - displayCount} remaining)
                </button>
              </motion.div>
            )}

            <div className="mt-3 text-center text-xs text-zinc-600">
              Showing {displayed.length} of {filtered.length} items
            </div>
          </>
        )}
      </motion.div>

      <AnimatePresence>
        {showClearConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={() => setShowClearConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[color:var(--vf-surface)] backdrop-blur-sm border border-[color:var(--vf-color-border)] rounded-xl p-5 max-w-sm w-full shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-lg bg-red-500/15 flex items-center justify-center">
                  <Trash2 size={16} className="text-red-400" />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-white">Clear all history?</h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    This action cannot be undone. {totalItems} items will be permanently deleted.
                  </p>
                </div>
              </div>
              <div className="flex gap-2 justify-end mt-4">
                <button
                  onClick={() => setShowClearConfirm(false)}
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleClearAll}
                  className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white text-sm transition-colors"
                >
                  Clear all
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}