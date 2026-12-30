import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BUNDLED_PUZZLES, mergePuzzles } from '../data/puzzles';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type GameProgress,
  type PuzzleEntry,
} from '../engine/types';
import { syncLatestNytHard } from '../services/nytSync';

const STORAGE_KEYS = {
  progress: '@nyt_hard:progress:v1',
  settings: '@nyt_hard:settings:v1',
  synced: '@nyt_hard:synced:v1',
  lastPlayed: '@nyt_hard:last_played:v1',
} as const;

export type SyncStatus = 'idle' | 'syncing' | 'updated' | 'up_to_date' | 'offline';

interface AppContextValue {
  hydrated: boolean;
  puzzles: PuzzleEntry[];
  puzzleByDate: Map<string, PuzzleEntry>;
  progressByDate: Record<string, GameProgress>;
  settings: AppSettings;
  lastPlayedDate: string | null;
  syncStatus: SyncStatus;
  saveProgress: (progress: GameProgress) => void;
  clearPuzzleProgress: (date: string) => void;
  clearAllProgress: () => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  triggerSync: () => Promise<SyncStatus>;
  setLastPlayedDate: (date: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [syncedPuzzles, setSyncedPuzzles] = useState<PuzzleEntry[]>([]);
  const [progressByDate, setProgressByDate] = useState<Record<string, GameProgress>>({});
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [lastPlayedDate, setLastPlayedState] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');

  const progressSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestProgressRef = useRef<Record<string, GameProgress>>({});
  latestProgressRef.current = progressByDate;

  const puzzles = useMemo(
    () => mergePuzzles(BUNDLED_PUZZLES, syncedPuzzles),
    [syncedPuzzles]
  );

  const puzzleByDate = useMemo(() => {
    const map = new Map<string, PuzzleEntry>();
    for (const p of puzzles) map.set(p.date, p);
    return map;
  }, [puzzles]);

  const puzzlesRef = useRef(puzzles);
  puzzlesRef.current = puzzles;

  const persistProgress = useCallback((next: Record<string, GameProgress>) => {
    if (progressSaveTimer.current) {
      clearTimeout(progressSaveTimer.current);
    }
    progressSaveTimer.current = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(next)).catch(() => {
        // Ignore transient storage errors
      });
    }, 250);
  }, []);

  const triggerSync = useCallback(async (): Promise<SyncStatus> => {
    setSyncStatus('syncing');
    const existingDates = new Set(puzzlesRef.current.map((p) => p.date));
    const result = await syncLatestNytHard(existingDates);
    if (result.added.length > 0) {
      setSyncedPuzzles((prev) => mergePuzzles(prev, result.added));
    }
    setSyncStatus(result.status);
    return result.status;
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [rawProgress, rawSettings, rawSynced, rawLastPlayed] =
          await AsyncStorage.multiGet([
            STORAGE_KEYS.progress,
            STORAGE_KEYS.settings,
            STORAGE_KEYS.synced,
            STORAGE_KEYS.lastPlayed,
          ]);

        if (!mounted) return;

        if (rawProgress[1]) {
          const parsed = JSON.parse(rawProgress[1]);
          if (parsed && typeof parsed === 'object') {
            setProgressByDate(parsed);
          }
        }
        if (rawSettings[1]) {
          const parsed = JSON.parse(rawSettings[1]);
          if (parsed && typeof parsed === 'object') {
            setSettings({ ...DEFAULT_SETTINGS, ...parsed });
          }
        }
        if (rawSynced[1]) {
          const parsed = JSON.parse(rawSynced[1]);
          if (Array.isArray(parsed)) {
            setSyncedPuzzles(parsed);
          }
        }
        if (rawLastPlayed[1]) {
          setLastPlayedState(rawLastPlayed[1]);
        }
      } catch {
        // Start with defaults if storage is corrupt
      } finally {
        if (mounted) {
          setHydrated(true);
        }
      }
    })();

    return () => {
      mounted = false;
      if (progressSaveTimer.current) {
        clearTimeout(progressSaveTimer.current);
      }
    };
  }, []);

  // Persist state changes cleanly after hydration (outside state updaters)
  const skipFirstProgress = useRef(true);
  const skipFirstSettings = useRef(true);
  const skipFirstSynced = useRef(true);

  useEffect(() => {
    if (!hydrated) return;
    if (skipFirstProgress.current) {
      skipFirstProgress.current = false;
      return;
    }
    persistProgress(progressByDate);
  }, [hydrated, progressByDate, persistProgress]);

  useEffect(() => {
    if (!hydrated) return;
    if (skipFirstSettings.current) {
      skipFirstSettings.current = false;
      return;
    }
    AsyncStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings)).catch(() => {});
  }, [hydrated, settings]);

  useEffect(() => {
    if (!hydrated) return;
    if (skipFirstSynced.current) {
      skipFirstSynced.current = false;
      return;
    }
    AsyncStorage.setItem(STORAGE_KEYS.synced, JSON.stringify(syncedPuzzles)).catch(() => {});
  }, [hydrated, syncedPuzzles]);

  // Run one non-blocking background sync after hydration
  const didInitialSync = useRef(false);
  useEffect(() => {
    if (hydrated && !didInitialSync.current) {
      didInitialSync.current = true;
      void triggerSync();
    }
  }, [hydrated, triggerSync]);

  const saveProgress = useCallback((progress: GameProgress) => {
    setProgressByDate((prev) => ({ ...prev, [progress.date]: progress }));
  }, []);

  const clearPuzzleProgress = useCallback((date: string) => {
    setProgressByDate((prev) => {
      const next = { ...prev };
      delete next[date];
      return next;
    });
  }, []);

  const clearAllProgress = useCallback(() => {
    setProgressByDate({});
    setLastPlayedState(null);
    AsyncStorage.multiRemove([STORAGE_KEYS.progress, STORAGE_KEYS.lastPlayed]).catch(() => {});
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const setLastPlayedDate = useCallback((date: string) => {
    setLastPlayedState(date);
    AsyncStorage.setItem(STORAGE_KEYS.lastPlayed, date).catch(() => {});
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      puzzles,
      puzzleByDate,
      progressByDate,
      settings,
      lastPlayedDate,
      syncStatus,
      saveProgress,
      clearPuzzleProgress,
      clearAllProgress,
      updateSettings,
      triggerSync,
      setLastPlayedDate,
    }),
    [
      hydrated,
      puzzles,
      puzzleByDate,
      progressByDate,
      settings,
      lastPlayedDate,
      syncStatus,
      saveProgress,
      clearPuzzleProgress,
      clearAllProgress,
      updateSettings,
      triggerSync,
      setLastPlayedDate,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

