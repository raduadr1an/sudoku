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
import { AppState, Platform } from 'react-native';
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
import { getEmailRedirectUrl, supabase } from '../services/supabase';

const STORAGE_KEYS = {
  legacyProgress: '@nyt_hard:progress:v1',
  guestProgress: '@nyt_hard:progress:guest:v1',
  settings: '@nyt_hard:settings:v1',
  settingsMeta: '@nyt_hard:settings_meta:v1',
  synced: '@nyt_hard:synced:v1',
  lastPlayed: '@nyt_hard:last_played:v1',
} as const;

function userProgressKey(userId: string): string {
  return `@nyt_hard:progress:user:${userId}:v1`;
}

function parseProgressRecord(raw: string | null): Record<string, GameProgress> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, GameProgress>) : {};
  } catch {
    return {};
  }
}

function parseMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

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
  cloudSyncSeq: number;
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
  resendConfirmation: (email: string) => Promise<{ error?: string }>;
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
  const [cloudSyncSeq, setCloudSyncSeq] = useState(0);

  const progressSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pendingCloudRef = useRef<Map<string, GameProgress>>(new Map());
  const settingsCloudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeBucketKeyRef = useRef<string>(STORAGE_KEYS.guestProgress);
  const settingsUpdatedAtRef = useRef<string | null>(null);
  const pendingSettingsUploadRef = useRef(false);
  const skipNextProgressPersistRef = useRef(false);
  const skipNextSettingsUploadRef = useRef(false);
  const lastSyncedUserIdRef = useRef<string | null>(null);

  const latestProgressRef = useRef<Record<string, GameProgress>>({});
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

  const cancelAllPendingTimers = useCallback(() => {
    if (progressSaveTimer.current) {
      clearTimeout(progressSaveTimer.current);
      progressSaveTimer.current = null;
    }
    if (settingsCloudTimer.current) {
      clearTimeout(settingsCloudTimer.current);
      settingsCloudTimer.current = null;
    }
    for (const t of cloudTimersRef.current.values()) clearTimeout(t);
    cloudTimersRef.current.clear();
    pendingCloudRef.current.clear();
    pendingSettingsUploadRef.current = false;
  }, []);

  const persistProgress = useCallback(
    (next: Record<string, GameProgress>, bucketKey?: string) => {
      const targetKey = bucketKey ?? activeBucketKeyRef.current;
      if (progressSaveTimer.current) {
        clearTimeout(progressSaveTimer.current);
      }
      progressSaveTimer.current = setTimeout(() => {
        progressSaveTimer.current = null;
        AsyncStorage.setItem(targetKey, JSON.stringify(next)).catch(() => {
          // Ignore transient storage errors
        });
      }, 250);
    },
    []
  );

  const flushLocalProgressNow = useCallback((bucketKey?: string) => {
    const targetKey = bucketKey ?? activeBucketKeyRef.current;
    if (progressSaveTimer.current) {
      clearTimeout(progressSaveTimer.current);
      progressSaveTimer.current = null;
    }
    AsyncStorage.setItem(targetKey, JSON.stringify(latestProgressRef.current)).catch(() => {
      // Ignore transient storage errors
    });
  }, []);

  const flushPendingSaves = useCallback(() => {
    // Persist latest local progress synchronously into active bucket
    flushLocalProgressNow(activeBucketKeyRef.current);

    const active = latestUserRef.current;
    if (!active) return;

    // Flush queued cloud progress writes
    for (const t of cloudTimersRef.current.values()) clearTimeout(t);
    cloudTimersRef.current.clear();

    const queued = Array.from(pendingCloudRef.current.values());
    pendingCloudRef.current.clear();
    if (queued.length > 0) {
      void (async () => {
        try {
          await upsertProgressRows(active.id, queued);
          const completed = queued.filter((p) => p.completed);
          if (completed.length > 0) {
            const name = latestDisplayNameRef.current ?? extractFallbackName(active);
            await upsertLeaderboardEntries(active.id, name, completed);
            setCloudSyncSeq((s) => s + 1);
          }
        } catch {
          // Will re-sync on next online runCloudSync
        }
      })();
    }

    // Flush queued settings upload
    if (settingsCloudTimer.current || pendingSettingsUploadRef.current) {
      if (settingsCloudTimer.current) {
        clearTimeout(settingsCloudTimer.current);
        settingsCloudTimer.current = null;
      }
      pendingSettingsUploadRef.current = false;
      upsertCloudSettings(
        active.id,
        latestSettingsRef.current,
        settingsUpdatedAtRef.current ?? new Date().toISOString()
      ).catch(() => {});
    }
  }, [flushLocalProgressNow]);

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
    const targetKey = userProgressKey(activeUser.id);
    setCloudSyncStatus('syncing');
    try {
      // First load this user's local bucket and any unmerged guest bucket
      const [rawUserBucket, rawGuestBucket] = await AsyncStorage.multiGet([
        targetKey,
        STORAGE_KEYS.guestProgress,
      ]);
      const userLocal = parseProgressRecord(rawUserBucket[1]);
      const guestLocal = parseProgressRecord(rawGuestBucket[1]);

      // Merge any unmerged guest plays into this user's local bucket first
      const withGuest =
        Object.keys(guestLocal).length > 0
          ? mergeProgressMaps(userLocal, guestLocal).merged
          : userLocal;

      // Also include any in-memory progress already loaded into this user's bucket
      const baseLocal =
        activeBucketKeyRef.current === targetKey
          ? mergeProgressMaps(withGuest, latestProgressRef.current).merged
          : withGuest;

      // Guard against stale async completion if user changed while awaiting storage
      if (latestUserRef.current?.id !== activeUser.id) return;

      // Switch active bucket to this user before updating state
      activeBucketKeyRef.current = targetKey;
      latestProgressRef.current = baseLocal;
      setProgressByDate(baseLocal);

      const resolvedName = await fetchOrCreateProfile(
        activeUser.id,
        extractFallbackName(activeUser)
      );
      if (latestUserRef.current?.id !== activeUser.id) return;
      setDisplayName(resolvedName);
      latestDisplayNameRef.current = resolvedName;

      const remote = await fetchCloudState(activeUser.id);
      if (latestUserRef.current?.id !== activeUser.id) return;

      const { merged, toUpload, changedLocally } = mergeProgressMaps(
        baseLocal,
        remote.progressByDate
      );

      // Persist merged state into this user's bucket and clear guest bucket
      // so a future account on this device never inherits this user's data.
      activeBucketKeyRef.current = targetKey;
      latestProgressRef.current = merged;
      await AsyncStorage.setItem(targetKey, JSON.stringify(merged));
      if (Object.keys(guestLocal).length > 0) {
        await AsyncStorage.removeItem(STORAGE_KEYS.guestProgress);
      }
      if (changedLocally || Object.keys(guestLocal).length > 0) {
        skipNextProgressPersistRef.current = true;
        setProgressByDate(merged);
      }

      // Settings newest-wins merge
      const localSettingsMs = parseMs(settingsUpdatedAtRef.current);
      const remoteSettingsMs = parseMs(remote.settingsUpdatedAt);
      if (remote.settings && remote.settingsUpdatedAt) {
        if (!localSettingsMs || remoteSettingsMs > localSettingsMs) {
          settingsUpdatedAtRef.current = remote.settingsUpdatedAt;
          AsyncStorage.setItem(STORAGE_KEYS.settingsMeta, remote.settingsUpdatedAt).catch(
            () => {}
          );
          skipNextSettingsUploadRef.current = true;
          setSettings((prev) => ({ ...prev, ...remote.settings }));
        } else if (localSettingsMs > remoteSettingsMs) {
          await upsertCloudSettings(
            activeUser.id,
            latestSettingsRef.current,
            settingsUpdatedAtRef.current ?? new Date().toISOString()
          );
        }
      } else {
        const stamp = settingsUpdatedAtRef.current ?? new Date().toISOString();
        settingsUpdatedAtRef.current = stamp;
        AsyncStorage.setItem(STORAGE_KEYS.settingsMeta, stamp).catch(() => {});
        await upsertCloudSettings(activeUser.id, latestSettingsRef.current, stamp);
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
      setCloudSyncSeq((s) => s + 1);
    } catch {
      // Even when offline, keep this user's own local bucket active
      if (latestUserRef.current?.id === activeUser.id) {
        try {
          const rawUserBucket = await AsyncStorage.getItem(targetKey);
          if (activeBucketKeyRef.current !== targetKey) {
            const local = parseProgressRecord(rawUserBucket);
            activeBucketKeyRef.current = targetKey;
            latestProgressRef.current = local;
            skipNextProgressPersistRef.current = true;
            setProgressByDate(local);
          }
        } catch {
          // Ignore storage read failure
        }
        setCloudSyncStatus('offline');
      }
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
        setCloudSyncSeq((s) => s + 1);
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

  // Hydrate local AsyncStorage state (with one-time legacy -> guest migration)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [
          rawLegacy,
          rawGuest,
          rawSettings,
          rawSettingsMeta,
          rawSynced,
          rawLastPlayed,
        ] = await AsyncStorage.multiGet([
          STORAGE_KEYS.legacyProgress,
          STORAGE_KEYS.guestProgress,
          STORAGE_KEYS.settings,
          STORAGE_KEYS.settingsMeta,
          STORAGE_KEYS.synced,
          STORAGE_KEYS.lastPlayed,
        ]);

        if (!mounted) return;

        let initialProgress: Record<string, GameProgress> = {};
        if (rawGuest[1]) {
          initialProgress = parseProgressRecord(rawGuest[1]);
        } else if (rawLegacy[1]) {
          initialProgress = parseProgressRecord(rawLegacy[1]);
          await AsyncStorage.setItem(
            STORAGE_KEYS.guestProgress,
            JSON.stringify(initialProgress)
          );
          await AsyncStorage.removeItem(STORAGE_KEYS.legacyProgress);
        }

        activeBucketKeyRef.current = STORAGE_KEYS.guestProgress;
        latestProgressRef.current = initialProgress;
        setProgressByDate(initialProgress);

        if (rawSettings[1]) {
          const parsed = JSON.parse(rawSettings[1]);
          if (parsed && typeof parsed === 'object') {
            setSettings({ ...DEFAULT_SETTINGS, ...parsed });
          }
        }
        if (rawSettingsMeta[1]) {
          settingsUpdatedAtRef.current = rawSettingsMeta[1];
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
      cancelAllPendingTimers();
    };
  }, [cancelAllPendingTimers]);

  // Flush pending local & cloud saves on app background / web tab hide or close
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        flushPendingSaves();
      }
    });

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVisibility = () => {
        if (document.visibilityState === 'hidden') {
          flushPendingSaves();
        }
      };
      const onPageHide = () => {
        flushPendingSaves();
      };
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', onPageHide);
      return () => {
        sub.remove();
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', onPageHide);
      };
    }

    return () => {
      sub.remove();
    };
  }, [flushPendingSaves]);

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
    if (skipNextProgressPersistRef.current) {
      skipNextProgressPersistRef.current = false;
      return;
    }
    persistProgress(progressByDate, activeBucketKeyRef.current);
  }, [hydrated, progressByDate, persistProgress]);

  useEffect(() => {
    if (!hydrated) return;
    if (skipFirstSettings.current) {
      skipFirstSettings.current = false;
      return;
    }
    AsyncStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings)).catch(() => {});

    if (skipNextSettingsUploadRef.current) {
      skipNextSettingsUploadRef.current = false;
      return;
    }
    const active = latestUserRef.current;
    if (active) {
      if (settingsCloudTimer.current) clearTimeout(settingsCloudTimer.current);
      pendingSettingsUploadRef.current = true;
      const stamp = settingsUpdatedAtRef.current ?? new Date().toISOString();
      settingsCloudTimer.current = setTimeout(() => {
        settingsCloudTimer.current = null;
        pendingSettingsUploadRef.current = false;
        upsertCloudSettings(active.id, settings, stamp).catch(() => {});
      }, 500);
    }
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

  // Run bidirectional cloud sync whenever local state is hydrated and a user signs in/changes
  useEffect(() => {
    if (!hydrated || authLoading) return;
    if (!user) {
      // Handle unexpected external sign-out (e.g. session invalidated)
      if (lastSyncedUserIdRef.current !== null) {
        const prevKey = userProgressKey(lastSyncedUserIdRef.current);
        flushLocalProgressNow(prevKey);
        cancelAllPendingTimers();
        lastSyncedUserIdRef.current = null;
        void AsyncStorage.getItem(STORAGE_KEYS.guestProgress).then((raw) => {
          if (latestUserRef.current) return;
          const guest = parseProgressRecord(raw);
          activeBucketKeyRef.current = STORAGE_KEYS.guestProgress;
          latestProgressRef.current = guest;
          skipNextProgressPersistRef.current = true;
          setProgressByDate(guest);
        });
      }
      return;
    }
    if (lastSyncedUserIdRef.current === user.id) return;
    if (lastSyncedUserIdRef.current !== null) {
      flushLocalProgressNow(userProgressKey(lastSyncedUserIdRef.current));
      cancelAllPendingTimers();
    }
    lastSyncedUserIdRef.current = user.id;
    void runCloudSync(user);
  }, [
    hydrated,
    authLoading,
    user,
    runCloudSync,
    flushLocalProgressNow,
    cancelAllPendingTimers,
  ]);

  const saveProgress = useCallback(
    (progress: GameProgress) => {
      const next = { ...latestProgressRef.current, [progress.date]: progress };
      latestProgressRef.current = next;
      setProgressByDate(next);
      scheduleCloudProgressUpload(progress);
    },
    [scheduleCloudProgressUpload]
  );

  const clearPuzzleProgress = useCallback((date: string) => {
    const existingTimer = cloudTimersRef.current.get(date);
    if (existingTimer) {
      clearTimeout(existingTimer);
      cloudTimersRef.current.delete(date);
    }
    pendingCloudRef.current.delete(date);

    const next = { ...latestProgressRef.current };
    delete next[date];
    latestProgressRef.current = next;
    setProgressByDate(next);

    const active = latestUserRef.current;
    if (active) {
      deleteCloudProgress(active.id, date).catch(() => {});
    }
  }, []);

  const clearAllProgress = useCallback(() => {
    cancelAllPendingTimers();
    latestProgressRef.current = {};
    setProgressByDate({});
    setLastPlayedState(null);
    AsyncStorage.multiRemove([
      activeBucketKeyRef.current,
      STORAGE_KEYS.legacyProgress,
      STORAGE_KEYS.lastPlayed,
    ]).catch(() => {});
    const active = latestUserRef.current;
    if (active) {
      deleteCloudProgress(active.id).catch(() => {});
    }
  }, [cancelAllPendingTimers]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    const now = new Date().toISOString();
    settingsUpdatedAtRef.current = now;
    AsyncStorage.setItem(STORAGE_KEYS.settingsMeta, now).catch(() => {});
    setSettings((prev) => ({ ...prev, ...patch }));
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
          emailRedirectTo: getEmailRedirectUrl(),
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

  const resendConfirmation = useCallback(
    async (email: string): Promise<{ error?: string }> => {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: {
          emailRedirectTo: getEmailRedirectUrl(),
        },
      });
      if (error) return { error: error.message };
      return {};
    },
    []
  );

  const signOut = useCallback(async () => {
    const prevUser = latestUserRef.current;
    if (prevUser && activeBucketKeyRef.current === userProgressKey(prevUser.id)) {
      flushLocalProgressNow(userProgressKey(prevUser.id));
    }
    cancelAllPendingTimers();
    lastSyncedUserIdRef.current = null;
    await supabase.auth.signOut();
    setUser(null);
    setDisplayName(null);
    setCloudSyncStatus('idle');
    setLastPlayedState(null);
    AsyncStorage.removeItem(STORAGE_KEYS.lastPlayed).catch(() => {});

    const rawGuest = await AsyncStorage.getItem(STORAGE_KEYS.guestProgress).catch(
      () => null
    );
    const guestMap = parseProgressRecord(rawGuest);
    activeBucketKeyRef.current = STORAGE_KEYS.guestProgress;
    latestProgressRef.current = guestMap;
    skipNextProgressPersistRef.current = true;
    setProgressByDate(guestMap);
  }, [flushLocalProgressNow, cancelAllPendingTimers]);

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
      cloudSyncSeq,
      saveProgress,
      clearPuzzleProgress,
      clearAllProgress,
      updateSettings,
      triggerSync,
      setLastPlayedDate,
      signIn,
      signUp,
      resendConfirmation,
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
      cloudSyncSeq,
      saveProgress,
      clearPuzzleProgress,
      clearAllProgress,
      updateSettings,
      triggerSync,
      setLastPlayedDate,
      signIn,
      signUp,
      resendConfirmation,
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
