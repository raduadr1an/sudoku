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
import { mergeProgressMaps } from '../engine/syncMerge';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type GameProgress,
  type PuzzleEntry,
} from '../engine/types';
import {
  deleteCloudProgress,
  fetchCloudState,
  fetchOrCreateProfile,
  sanitizeDisplayName,
  updateDisplayName,
  upsertCloudSettings,
  upsertLeaderboardEntries,
  upsertProgressRows,
} from '../services/cloudSync';
import { syncLatestNytHard } from '../services/nytSync';
import { supabase } from '../services/supabase';

const STORAGE_KEYS = {
  progress: '@nyt_hard:progress:v1',
  settings: '@nyt_hard:settings:v1',
  synced: '@nyt_hard:synced:v1',
  lastPlayed: '@nyt_hard:last_played:v1',
} as const;

export type SyncStatus = 'idle' | 'syncing' | 'updated' | 'up_to_date' | 'offline';
export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface AuthUserSummary {
  id: string;
  email: string;
  metadataName?: string;
}

interface AppContextValue {
  hydrated: boolean;
  puzzles: PuzzleEntry[];
  puzzleByDate: Map<string, PuzzleEntry>;
  progressByDate: Record<string, GameProgress>;
  settings: AppSettings;
  lastPlayedDate: string | null;
  syncStatus: SyncStatus;
  user: AuthUserSummary | null;
  displayName: string | null;
  authLoading: boolean;
  cloudSyncStatus: CloudSyncStatus;
  saveProgress: (progress: GameProgress) => void;
  clearPuzzleProgress: (date: string) => void;
  clearAllProgress: () => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  triggerSync: () => Promise<SyncStatus>;
  setLastPlayedDate: (date: string) => void;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ error?: string; needsEmailConfirmation?: boolean }>;
  signOut: () => Promise<void>;
  changeDisplayName: (name: string) => Promise<{ error?: string }>;
  syncCloudNow: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function extractFallbackName(user: AuthUserSummary): string {
  if (user.metadataName && user.metadataName.trim().length > 0) {
    return sanitizeDisplayName(user.metadataName);
  }
  const emailPrefix = user.email.split('@')[0] || 'Player';
  return sanitizeDisplayName(emailPrefix);
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [syncedPuzzles, setSyncedPuzzles] = useState<PuzzleEntry[]>([]);
  const [progressByDate, setProgressByDate] = useState<Record<string, GameProgress>>({});
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [lastPlayedDate, setLastPlayedState] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');

  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('idle');

  const progressSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pendingCloudRef = useRef<Map<string, GameProgress>>(new Map());
  const settingsCloudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const latestProgressRef = useRef<Record<string, GameProgress>>({});
  latestProgressRef.current = progressByDate;
  const latestUserRef = useRef<AuthUserSummary | null>(null);
  latestUserRef.current = user;
  const latestDisplayNameRef = useRef<string | null>(null);
  latestDisplayNameRef.current = displayName;
  const latestSettingsRef = useRef<AppSettings>(settings);
  latestSettingsRef.current = settings;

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

  const runCloudSync = useCallback(async (activeUser: AuthUserSummary) => {
    setCloudSyncStatus('syncing');
    try {
      const resolvedName = await fetchOrCreateProfile(
        activeUser.id,
        extractFallbackName(activeUser)
      );
      setDisplayName(resolvedName);
      latestDisplayNameRef.current = resolvedName;

      const remote = await fetchCloudState(activeUser.id);
      const { merged, toUpload, changedLocally } = mergeProgressMaps(
        latestProgressRef.current,
        remote.progressByDate
      );

      if (changedLocally) {
        setProgressByDate(merged);
      }

      if (remote.settings) {
        setSettings((prev) => ({ ...prev, ...remote.settings }));
      } else {
        await upsertCloudSettings(activeUser.id, latestSettingsRef.current);
      }

      if (toUpload.length > 0) {
        await upsertProgressRows(activeUser.id, toUpload);
      }

      // Ensure all completed solves in the merged state appear on the leaderboard
      const allCompleted = Object.values(merged).filter((p) => p.completed);
      if (allCompleted.length > 0) {
        await upsertLeaderboardEntries(activeUser.id, resolvedName, allCompleted);
      }

      setCloudSyncStatus('synced');
    } catch {
      setCloudSyncStatus('offline');
    }
  }, []);

  const syncCloudNow = useCallback(async () => {
    const active = latestUserRef.current;
    if (!active) return;
    await runCloudSync(active);
  }, [runCloudSync]);

  const flushSingleCloudProgress = useCallback(async (progress: GameProgress) => {
    const active = latestUserRef.current;
    if (!active) return;
    try {
      await upsertProgressRows(active.id, [progress]);
      if (progress.completed) {
        const name = latestDisplayNameRef.current ?? extractFallbackName(active);
        await upsertLeaderboardEntries(active.id, name, [progress]);
      }
      setCloudSyncStatus('synced');
    } catch {
      setCloudSyncStatus('offline');
    }
  }, []);

  const scheduleCloudProgressUpload = useCallback(
    (progress: GameProgress) => {
      if (!latestUserRef.current) return;

      const existingTimer = cloudTimersRef.current.get(progress.date);
      if (existingTimer) {
        clearTimeout(existingTimer);
        cloudTimersRef.current.delete(progress.date);
      }

      // Submit immediately when solved so the Daily Leaderboard updates right away
      if (progress.completed) {
        pendingCloudRef.current.delete(progress.date);
        void flushSingleCloudProgress(progress);
        return;
      }

      pendingCloudRef.current.set(progress.date, progress);
      const timer = setTimeout(() => {
        cloudTimersRef.current.delete(progress.date);
        const queued = pendingCloudRef.current.get(progress.date);
        pendingCloudRef.current.delete(progress.date);
        if (queued) {
          void flushSingleCloudProgress(queued);
        }
      }, 1500);
      cloudTimersRef.current.set(progress.date, timer);
    },
    [flushSingleCloudProgress]
  );

  // Hydrate local AsyncStorage state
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
      if (progressSaveTimer.current) clearTimeout(progressSaveTimer.current);
      if (settingsCloudTimer.current) clearTimeout(settingsCloudTimer.current);
      for (const t of cloudTimersRef.current.values()) clearTimeout(t);
      cloudTimersRef.current.clear();
    };
  }, []);

  // Listen to Supabase auth session
  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const sUser = data.session?.user;
        if (sUser) {
          setUser({
            id: sUser.id,
            email: sUser.email ?? '',
            metadataName:
              typeof sUser.user_metadata?.display_name === 'string'
                ? sUser.user_metadata.display_name
                : undefined,
          });
        } else {
          setUser(null);
          setDisplayName(null);
        }
        setAuthLoading(false);
      })
      .catch(() => {
        if (mounted) setAuthLoading(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const sUser = session?.user;
      if (sUser) {
        setUser({
          id: sUser.id,
          email: sUser.email ?? '',
          metadataName:
            typeof sUser.user_metadata?.display_name === 'string'
              ? sUser.user_metadata.display_name
              : undefined,
        });
      } else {
        setUser(null);
        setDisplayName(null);
        setCloudSyncStatus('idle');
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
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

  // Run one non-blocking daily puzzle sync after hydration
  const didInitialSync = useRef(false);
  useEffect(() => {
    if (hydrated && !didInitialSync.current) {
      didInitialSync.current = true;
      void triggerSync();
    }
  }, [hydrated, triggerSync]);

  // Run bidirectional cloud sync whenever local state is hydrated and a user signs in
  const lastSyncedUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!hydrated || authLoading) return;
    if (!user) {
      lastSyncedUserIdRef.current = null;
      return;
    }
    if (lastSyncedUserIdRef.current === user.id) return;
    lastSyncedUserIdRef.current = user.id;
    void runCloudSync(user);
  }, [hydrated, authLoading, user, runCloudSync]);

  const saveProgress = useCallback(
    (progress: GameProgress) => {
      setProgressByDate((prev) => ({ ...prev, [progress.date]: progress }));
      scheduleCloudProgressUpload(progress);
    },
    [scheduleCloudProgressUpload]
  );

  const clearPuzzleProgress = useCallback((date: string) => {
    setProgressByDate((prev) => {
      const next = { ...prev };
      delete next[date];
      return next;
    });
    const active = latestUserRef.current;
    if (active) {
      deleteCloudProgress(active.id, date).catch(() => {});
    }
  }, []);

  const clearAllProgress = useCallback(() => {
    setProgressByDate({});
    setLastPlayedState(null);
    AsyncStorage.multiRemove([STORAGE_KEYS.progress, STORAGE_KEYS.lastPlayed]).catch(() => {});
    const active = latestUserRef.current;
    if (active) {
      deleteCloudProgress(active.id).catch(() => {});
    }
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      const active = latestUserRef.current;
      if (active) {
        if (settingsCloudTimer.current) clearTimeout(settingsCloudTimer.current);
        settingsCloudTimer.current = setTimeout(() => {
          upsertCloudSettings(active.id, next).catch(() => {});
        }, 500);
      }
      return next;
    });
  }, []);

  const setLastPlayedDate = useCallback((date: string) => {
    setLastPlayedState(date);
    AsyncStorage.setItem(STORAGE_KEYS.lastPlayed, date).catch(() => {});
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error?: string }> => {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) return { error: error.message };
      return {};
    },
    []
  );

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      rawDisplayName: string
    ): Promise<{ error?: string; needsEmailConfirmation?: boolean }> => {
      const cleanName = sanitizeDisplayName(rawDisplayName);
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            display_name: cleanName,
          },
        },
      });
      if (error) return { error: error.message };
      if (!data.session) {
        return { needsEmailConfirmation: true };
      }
      setDisplayName(cleanName);
      return {};
    },
    []
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setDisplayName(null);
    setCloudSyncStatus('idle');
    lastSyncedUserIdRef.current = null;
  }, []);

  const changeDisplayName = useCallback(
    async (rawName: string): Promise<{ error?: string }> => {
      const active = latestUserRef.current;
      if (!active) return { error: 'Not signed in.' };
      try {
        const saved = await updateDisplayName(active.id, rawName);
        setDisplayName(saved);
        latestDisplayNameRef.current = saved;
        return {};
      } catch (err: any) {
        return { error: err?.message ?? 'Could not update display name.' };
      }
    },
    []
  );

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      puzzles,
      puzzleByDate,
      progressByDate,
      settings,
      lastPlayedDate,
      syncStatus,
      user,
      displayName,
      authLoading,
      cloudSyncStatus,
      saveProgress,
      clearPuzzleProgress,
      clearAllProgress,
      updateSettings,
      triggerSync,
      setLastPlayedDate,
      signIn,
      signUp,
      signOut,
      changeDisplayName,
      syncCloudNow,
    }),
    [
      hydrated,
      puzzles,
      puzzleByDate,
      progressByDate,
      settings,
      lastPlayedDate,
      syncStatus,
      user,
      displayName,
      authLoading,
      cloudSyncStatus,
      saveProgress,
      clearPuzzleProgress,
      clearAllProgress,
      updateSettings,
      triggerSync,
      setLastPlayedDate,
      signIn,
      signUp,
      signOut,
      changeDisplayName,
      syncCloudNow,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
