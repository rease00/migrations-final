
import { useState, useRef, useEffect } from "react";
import { Music, Play, Pause, Volume2 } from "lucide-react";
import { Slider } from "@/ui/Slider";

export interface BackgroundMusicTrack {
  id: string;
  name: string;
  url: string;
  genre: string;
}

const PREMIUM_TRACKS: BackgroundMusicTrack[] = [
  { id: "space", name: "Deep Space Ambient", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3", genre: "Atmospheric" },
  { id: "piano", name: "Ambient Piano Soft", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3", genre: "Classical" },
  { id: "lofi", name: "Lofi Study Beats", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3", genre: "Relaxing" },
  { id: "synth", name: "Cyberpunk Pads", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3", genre: "Sci-Fi" },
];

interface MixPanelProps {
  selectedTrackId: string | null;
  onSelectTrack: (id: string | null) => void;
  volume: number;
  onVolumeChange: (v: number) => void;
  customMusicTrackUpload?: any;
  onUploadCustomTrack?: (nextUpload: any) => void;
}

export function MixPanel({
  selectedTrackId,
  onSelectTrack,
  volume,
  onVolumeChange,
  customMusicTrackUpload,
  onUploadCustomTrack,
}: MixPanelProps) {
  const [playingPreviewId, setPlayingPreviewId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Clean up preview audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleTogglePreview = (track: BackgroundMusicTrack, e: React.MouseEvent) => {
    e.stopPropagation();

    if (playingPreviewId === track.id) {
      audioRef.current?.pause();
      setPlayingPreviewId(null);
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      audioRef.current = new Audio(track.url);
      audioRef.current.volume = volume / 100 * 0.5; // limit preview volume to avoid ear blast
      audioRef.current.play().catch(() => {});
      setPlayingPreviewId(track.id);

      audioRef.current.onended = () => {
        setPlayingPreviewId(null);
      };
    }
  };

  const handleSelectTrack = (trackId: string) => {
    if (selectedTrackId === trackId) {
      onSelectTrack(null);
    } else {
      onSelectTrack(trackId);
    }
  };

  return (
    <div className="flex h-full flex-col p-4 gap-6">
      <div className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vf-color-text-muted)] flex items-center gap-1.5">
          <Music className="h-4 w-4 text-[var(--aurora-2)]" aria-hidden="true" />
          Background Sound Blending
        </h3>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--vf-color-text-muted)] font-medium flex items-center gap-1.5">
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Soundtrack Volume
            </span>
            <span className="text-[var(--vf-color-text)] font-semibold tabular-nums bg-white/5 px-2 py-0.5 rounded">
              {volume}%
            </span>
          </div>
          <Slider
            value={[volume]}
            min={0}
            max={100}
            step={1}
            disabled={!selectedTrackId}
            onValueChange={(val) => val[0] != null && onVolumeChange(val[0])}
          />
          <p className="text-xs text-[var(--vf-color-text-muted)]/60">
            Sets the blend ratio of background audio underneath speech elements.
          </p>
        </div>
      </div>

      <hr className="border-white/5" />

      <div className="flex-1 space-y-2">
        <h4 className="text-xs font-semibold text-[var(--vf-color-text-muted)]">Premium Ambient Library</h4>

        <div className="space-y-2">
          {PREMIUM_TRACKS.map((t) => {
            const isSelected = selectedTrackId === t.id;
            const isPreviewing = playingPreviewId === t.id;

            return (
              <div
                key={t.id}
                onClick={() => handleSelectTrack(t.id)}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer ${
                  isSelected
                    ? "bg-[var(--aurora-2)]/15 border border-[var(--aurora-2)]/25 text-[var(--vf-color-text)]"
                    : "bg-white/5 border border-white/5 text-[var(--vf-color-text-muted)] hover:bg-white/10 hover:text-white"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">{t.name}</p>
                  <p className="text-xs opacity-60 mt-0.5">{t.genre}</p>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleTogglePreview(t, e)}
                  className={`rounded-full p-2.5 transition-all ${
                    isPreviewing
                      ? "bg-rose-500/20 text-rose-400"
                      : "bg-white/5 text-[var(--vf-color-text-muted)] hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {isPreviewing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
