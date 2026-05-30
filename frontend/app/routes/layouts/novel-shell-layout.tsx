import React, { useRef, useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router';
import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Disc, Sparkles, Mic, Menu, X, Settings } from 'lucide-react';
import { WebNovelSidebar } from '../../../src/features/novel/components/WebNovelSidebar';
import { useNovelAudioStore } from '../../../src/features/novel/stores/useNovelAudioStore';
import { GlassPanel } from '../../../src/ui/GlassPanel';
import { cn } from '../../../src/ui/cn';

export default function NovelShellLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const {
    currentBook,
    currentChapter,
    isPlaying,
    currentTime,
    duration,
    speed,
    volume,
    equalizerActive,
    audioUrl,
    setPlaying,
    setCurrentTime,
    setDuration,
    setSpeed,
    setVolume,
    setEqualizerActive,
  } = useNovelAudioStore();

  // Sync HTML5 Audio element
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audioUrl) {
      if (audio.src !== audioUrl) {
        audio.src = audioUrl;
        audio.load();
      }
      
      if (isPlaying) {
        audio.play().catch((err) => {
          console.warn('Playback failed', err);
          setPlaying(false);
        });
      } else {
        audio.pause();
      }
    } else {
      audio.pause();
    }
  }, [audioUrl, isPlaying, setPlaying]);

  // Sync playback rate (speed)
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  // Sync volume & mute
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  const handlePlayPause = () => {
    if (!audioUrl) return;
    setPlaying(!isPlaying);
  };

  const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = parseFloat(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
      setCurrentTime(nextTime);
    }
  };

  const handleSkip = (seconds: number) => {
    if (audioRef.current) {
      let nextTime = audioRef.current.currentTime + seconds;
      if (nextTime < 0) nextTime = 0;
      if (nextTime > duration) nextTime = duration;
      audioRef.current.currentTime = nextTime;
      setCurrentTime(nextTime);
    }
  };

  const formatTime = (time: number) => {
    if (isNaN(time)) return '0:00';
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Close mobile navigation menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#030712] text-white">
      {/* Hidden audio element */}
      <audio
        ref={audioRef}
        onTimeUpdate={() => {
          if (audioRef.current) {
            setCurrentTime(audioRef.current.currentTime);
          }
        }}
        onDurationChange={() => {
          if (audioRef.current) {
            setDuration(audioRef.current.duration || 0);
          }
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) {
            setDuration(audioRef.current.duration || 0);
          }
        }}
        onEnded={() => setPlaying(false)}
        crossOrigin="anonymous"
      />

      {/* Sidebar Navigation */}
      <WebNovelSidebar />

      {/* Mobile Top Header */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden relative">
        <header className="md:hidden shrink-0 flex items-center justify-between px-4 py-2 border-b border-white/5 bg-[#02050c]/90 backdrop-blur-xl z-20">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-violet-400" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em] bg-gradient-to-r from-violet-400 to-indigo-300 bg-clip-text text-transparent">
              Novel
            </span>
          </div>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1 rounded-lg text-slate-400 hover:text-white"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </header>

        {/* Mobile Navigation Drawer - Compact */}
        {mobileMenuOpen && (
          <div className="md:hidden absolute inset-0 z-30 bg-[#030712]/98 backdrop-blur-3xl flex flex-col p-4 animate-fade-in">
            <div className="flex items-center justify-between pb-4 border-b border-white/5">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Menu</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>
            
            <nav className="flex-1 py-6 space-y-2">
              {[
                { to: '/novel', label: 'Home' },
                { to: '/novel/library', label: 'Library' },
              ].map((item) => (
                <button
                  key={item.to}
                  onClick={() => {
                    navigate(item.to);
                    setMobileMenuOpen(false);
                  }}
                  className={cn(
                    "w-full text-left py-2.5 px-4 rounded-lg text-xs font-black uppercase tracking-wider transition-all",
                    location.pathname === item.to
                      ? "bg-violet-500/10 text-violet-300 border border-violet-500/20"
                      : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <button
              onClick={() => {
                navigate('/app/studio');
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-[10px] font-black uppercase tracking-widest text-cyan-400 border border-cyan-500/20 bg-cyan-500/5"
            >
              <Mic size={12} />
              <span>Studio</span>
            </button>
          </div>
        )}

        {/* Main Body Content */}
        <main className="flex-1 min-h-0 overflow-y-auto pb-32">
          <Outlet />
        </main>

        {/* Sticky Audiobook Player Dock */}
        <div className="absolute bottom-4 left-4 right-4 z-40">
          <GlassPanel
            intensity={3}
            anchor="center"
            className="flex flex-col md:flex-row items-center justify-between gap-4 p-4 md:px-6 md:py-3 border border-white/10 bg-slate-950/70 shadow-[0_20px_50px_rgba(0,0,0,0.5),0_0_2px_rgba(255,255,255,0.05),0_0_20px_rgba(139,92,246,0.05)] rounded-2xl"
          >
            {/* Left: Book Meta Info */}
            <div className="flex items-center gap-3.5 w-full md:w-1/4 min-w-0">
              <div className="relative shrink-0 w-11 h-11 rounded-lg overflow-hidden bg-gradient-to-br from-violet-600/40 to-indigo-900/60 border border-white/10 flex items-center justify-center shadow-inner group">
                {currentBook?.coverUrl ? (
                  <img
                    src={currentBook.coverUrl}
                    alt={currentBook.title}
                    className={cn(
                      "w-full h-full object-cover transition-transform duration-700",
                      isPlaying && "scale-105"
                    )}
                  />
                ) : (
                  <Disc size={20} className={cn("text-violet-400/80", isPlaying && "animate-spin [animation-duration:8s]")} />
                )}
                {isPlaying && (
                  <div className="absolute inset-0 bg-violet-950/20 flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-ping" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-100 truncate">
                  {currentBook ? currentBook.title : 'No Audiobook Active'}
                </h4>
                <p className="text-[10px] font-medium text-slate-400 truncate mt-0.5">
                  {currentChapter ? currentChapter.title : 'Select a book chapter to listen'}
                </p>
              </div>
            </div>

            {/* Middle: Playback controls & Seek Bar */}
            <div className="flex flex-col items-center gap-2 flex-1 w-full max-w-xl">
              <div className="flex items-center gap-4">
                {/* Skip back 15s */}
                <button
                  onClick={() => handleSkip(-15)}
                  disabled={!audioUrl}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
                  title="Rewind 15 seconds"
                >
                  <SkipBack size={15} />
                </button>

                {/* Play / Pause */}
                <button
                  onClick={handlePlayPause}
                  disabled={!audioUrl}
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-full text-black shadow-lg transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none",
                    isPlaying
                      ? "bg-violet-400 hover:bg-violet-300 hover:scale-105 active:scale-95"
                      : "bg-white hover:bg-slate-100 hover:scale-105 active:scale-95"
                  )}
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? (
                    <Pause size={16} fill="currentColor" />
                  ) : (
                    <Play size={16} fill="currentColor" className="ml-0.5" />
                  )}
                </button>

                {/* Skip forward 15s */}
                <button
                  onClick={() => handleSkip(15)}
                  disabled={!audioUrl}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
                  title="Forward 15 seconds"
                >
                  <SkipForward size={15} />
                </button>
              </div>

              {/* Progress Slider */}
              <div className="flex items-center gap-3 w-full text-[10px] font-mono text-slate-500">
                <span className="w-8 text-right tabular-nums">{formatTime(currentTime)}</span>
                <div className="flex-1 relative h-4 flex items-center group">
                  <div className="absolute inset-x-0 h-1 rounded-full bg-white/10" />
                  <div
                    className="absolute left-0 h-1 rounded-full bg-gradient-to-r from-violet-500 to-indigo-400"
                    style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={duration || 0}
                    value={currentTime}
                    onChange={handleTimeChange}
                    disabled={!audioUrl}
                    className="absolute inset-x-0 w-full h-4 opacity-0 cursor-pointer disabled:pointer-events-none z-10"
                  />
                  {/* Thumb bar */}
                  <div
                    className="absolute w-2 h-2 rounded-full bg-white opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                    style={{
                      left: `calc(${duration > 0 ? (currentTime / duration) * 100 : 0}% - 4px)`
                    }}
                  />
                </div>
                <span className="w-8 tabular-nums">{formatTime(duration)}</span>
              </div>
            </div>

            {/* Right: Speeds, Equalizer, and Volume */}
            <div className="flex items-center justify-end gap-4 w-full md:w-1/4">
              {/* Equalizer animation */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setEqualizerActive(!equalizerActive)}
                  disabled={!audioUrl}
                  className={cn(
                    "text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded border transition-all",
                    equalizerActive && audioUrl
                      ? "border-violet-500/30 bg-violet-500/10 text-violet-400"
                      : "border-white/5 text-slate-500"
                  )}
                  title="Toggle Visual Equalizer"
                >
                  EQ
                </button>
                {equalizerActive && isPlaying && audioUrl && (
                  <div className="flex items-end gap-[2px] h-3.5 w-5 justify-center shrink-0">
                    {[1.2, 0.7, 1.4, 0.9, 1.1].map((delayMultiplier, i) => (
                      <span
                        key={i}
                        className="w-[2px] bg-violet-400 rounded-t"
                        style={{
                          height: '100%',
                          transformOrigin: 'bottom',
                          animation: `bounce-bar ${delayMultiplier}s ease-in-out infinite`,
                          minHeight: '2px',
                        }}
                      />
                    ))}
                    <style>{`
                      @keyframes bounce-bar {
                        0%, 100% { transform: scaleY(0.2); }
                        50% { transform: scaleY(1); }
                      }
                    `}</style>
                  </div>
                )}
              </div>

              {/* Speed Controller */}
              <select
                value={speed}
                onChange={(e) => setSpeed(parseFloat(e.target.value))}
                disabled={!audioUrl}
                className="bg-transparent border-0 text-[10px] font-bold text-slate-400 hover:text-white outline-none cursor-pointer"
                title="Playback Speed"
              >
                <option value="0.75" className="bg-slate-900">0.75x</option>
                <option value="1.0" className="bg-slate-900">1.0x</option>
                <option value="1.25" className="bg-slate-900">1.25x</option>
                <option value="1.5" className="bg-slate-900">1.5x</option>
                <option value="2.0" className="bg-slate-900">2.0x</option>
              </select>

              <div className="h-4 w-px bg-white/10 shrink-0" />

              {/* Volume Slider */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsMuted(!isMuted)}
                  disabled={!audioUrl}
                  className="text-slate-400 hover:text-white disabled:opacity-40"
                >
                  {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  disabled={!audioUrl}
                  className="w-16 h-1 rounded-full bg-white/10 accent-violet-400 cursor-pointer disabled:opacity-40"
                  title="Volume"
                />
              </div>
            </div>
          </GlassPanel>
        </div>
      </div>
    </div>
  );
}
