import { create } from 'zustand';
import type { Book, ReaderChapter } from '../../library/model/types';

export interface NovelAudioState {
  currentBook: Book | null;
  currentChapter: ReaderChapter | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  speed: number;
  volume: number;
  equalizerActive: boolean;
  audioUrl: string | null;

  // Actions
  playBook: (book: Book, chapter: ReaderChapter, audioUrl: string | null) => void;
  setPlaying: (isPlaying: boolean) => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setSpeed: (speed: number) => void;
  setVolume: (volume: number) => void;
  setEqualizerActive: (active: boolean) => void;
  reset: () => void;
}

export const useNovelAudioStore = create<NovelAudioState>((set) => {
  // Try to load initial state from localStorage if available
  let initialBook: Book | null = null;
  let initialChapter: ReaderChapter | null = null;
  let initialAudioUrl: string | null = null;
  let initialSpeed = 1.0;
  let initialVolume = 0.8;

  if (typeof window !== 'undefined') {
    try {
      const storedBook = localStorage.getItem('vf:novel-player:book');
      const storedChapter = localStorage.getItem('vf:novel-player:chapter');
      const storedAudio = localStorage.getItem('vf:novel-player:audio-url');
      const storedSpeed = localStorage.getItem('vf:novel-player:speed');
      const storedVolume = localStorage.getItem('vf:novel-player:volume');

      if (storedBook) initialBook = JSON.parse(storedBook);
      if (storedChapter) initialChapter = JSON.parse(storedChapter);
      if (storedAudio) initialAudioUrl = storedAudio;
      if (storedSpeed) initialSpeed = parseFloat(storedSpeed) || 1.0;
      if (storedVolume) initialVolume = parseFloat(storedVolume) || 0.8;
    } catch (e) {
      // kept for prod error visibility
      console.warn('Failed to load initial audiobook player state from local storage', e);
    }
  }

  return {
    currentBook: initialBook,
    currentChapter: initialChapter,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    speed: initialSpeed,
    volume: initialVolume,
    equalizerActive: true,
    audioUrl: initialAudioUrl,

    playBook: (book, chapter, audioUrl) => set(() => {
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('vf:novel-player:book', JSON.stringify(book));
          localStorage.setItem('vf:novel-player:chapter', JSON.stringify(chapter));
          if (audioUrl) {
            localStorage.setItem('vf:novel-player:audio-url', audioUrl);
          } else {
            localStorage.removeItem('vf:novel-player:audio-url');
          }
        } catch {}
      }
      return {
        currentBook: book,
        currentChapter: chapter,
        audioUrl: audioUrl,
        isPlaying: true,
        currentTime: 0,
        duration: 0,
      };
    }),

    setPlaying: (isPlaying) => set({ isPlaying }),
    setCurrentTime: (currentTime) => set({ currentTime }),
    setDuration: (duration) => set({ duration }),
    
    setSpeed: (speed) => set(() => {
      if (typeof window !== 'undefined') {
        localStorage.setItem('vf:novel-player:speed', String(speed));
      }
      return { speed };
    }),

    setVolume: (volume) => set(() => {
      if (typeof window !== 'undefined') {
        localStorage.setItem('vf:novel-player:volume', String(volume));
      }
      return { volume };
    }),

    setEqualizerActive: (equalizerActive) => set({ equalizerActive }),

    reset: () => set(() => {
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem('vf:novel-player:book');
          localStorage.removeItem('vf:novel-player:chapter');
          localStorage.removeItem('vf:novel-player:audio-url');
        } catch {}
      }
      return {
        currentBook: null,
        currentChapter: null,
        audioUrl: null,
        isPlaying: false,
        currentTime: 0,
        duration: 0,
      };
    }),
  };
});
