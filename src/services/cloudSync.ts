import { parseGrid } from '../engine/board';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type GameProgress,
  type MistakeMode,
} from '../engine/types';
import { supabase } from './supabase';

export interface PuzzleProgressRow {
  user_id: string;
  puzzle_date: string;
  values_str: string;
  candidates: number[];
  elapsed_seconds: number;
  completed: boolean;
  completed_at: string | null;
  hints_used: number;
  mistakes_count: number;
  auto_candidates_used: boolean;
  auto_candidates_enabled: boolean;
  auto_eliminated: number[];
  updated_at: string;
}

export interface UserSettingsRow {
  user_id: string;
  mistake_mode: MistakeMode;
  auto_remove_candidates: boolean;
  highlight_matching_digits: boolean;
  show_remaining_counts: boolean;
  show_timer: boolean;
  haptics_enabled: boolean;
  updated_at: string;
}

export interface LeaderboardEntry {
  puzzle_date: string;
  user_id: string;
  display_name: string;
  elapsed_seconds: number;
  hints_used: number;
  mistakes_count: number;
  clean_solve: boolean;
  completed_at: string;
}

export function sanitizeDisplayName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  return trimmed.slice(0, 32) || 'Player';
}

export function progressToRow(userId: string, progress: GameProgress): PuzzleProgressRow {
  const valuesStr = progress.values
    .slice(0, 81)
    .map((v) => (v >= 1 && v <= 9 ? String(v) : '0'))
    .join('')
    .padEnd(81, '0');

  const candidates = new Array<number>(81);
  const autoEliminated = new Array<number>(81);
  for (let i = 0; i < 81; i++) {
    const c = progress.candidates[i] ?? 0;
    candidates[i] = Number.isFinite(c) ? c & 0x1ff : 0;
    const e = progress.autoEliminated?.[i] ?? 0;
    autoEliminated[i] = Number.isFinite(e) ? e & 0x1ff : 0;
  }

  return {
    user_id: userId,
    puzzle_date: progress.date,
    values_str: valuesStr,
    candidates,
    elapsed_seconds: Math.max(0, Math.floor(progress.elapsedSeconds)),
    completed: Boolean(progress.completed),
    completed_at: progress.completed ? progress.completedAt ?? progress.updatedAt : null,
    hints_used: Math.max(0, Math.floor(progress.hintsUsed)),
    mistakes_count: Math.max(0, Math.floor(progress.mistakesCount)),
    auto_candidates_used: Boolean(progress.autoCandidatesUsed),
    auto_candidates_enabled: Boolean(progress.autoCandidatesEnabled),
    auto_eliminated: autoEliminated,
    updated_at: progress.updatedAt || new Date().toISOString(),
  };
}

export function rowToProgress(row: PuzzleProgressRow): GameProgress {
  const candidates = new Array<number>(81).fill(0);
  const autoEliminated = new Array<number>(81).fill(0);
  for (let i = 0; i < 81; i++) {
    candidates[i] = Number(row.candidates?.[i] ?? 0) & 0x1ff;
    autoEliminated[i] = Number(row.auto_eliminated?.[i] ?? 0) & 0x1ff;
  }
  return {
    date: row.puzzle_date,
    values: parseGrid(row.values_str),
    candidates,
    history: [],
    elapsedSeconds: row.elapsed_seconds,
    completed: row.completed,
    completedAt: row.completed_at ?? undefined,
    hintsUsed: row.hints_used,
    mistakesCount: row.mistakes_count,
    autoCandidatesUsed: row.auto_candidates_used,
    autoCandidatesEnabled: Boolean(row.auto_candidates_enabled),
    autoEliminated,
    updatedAt: row.updated_at,
  };
}

export function settingsRowToApp(row: UserSettingsRow): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    theme: 'light',
    mistakeMode: row.mistake_mode,
    autoRemoveCandidates: row.auto_remove_candidates,
    highlightMatchingDigits: row.highlight_matching_digits,
    showRemainingCounts: row.show_remaining_counts,
    showTimer: row.show_timer,
    hapticsEnabled: row.haptics_enabled,
  };
}

export async function fetchOrCreateProfile(
  userId: string,
  fallbackDisplayName: string
): Promise<string> {
  const { data, error } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  if (data?.display_name) return data.display_name;

  const clean = sanitizeDisplayName(fallbackDisplayName);
  const { error: upsertErr } = await supabase.from('profiles').upsert(
    {
      user_id: userId,
      display_name: clean,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (upsertErr) throw upsertErr;
  return clean;
}

export async function updateDisplayName(userId: string, rawName: string): Promise<string> {
  const clean = sanitizeDisplayName(rawName);
  if (clean.length < 1) {
    throw new Error('Display name cannot be empty.');
  }

  const { error: profErr } = await supabase
    .from('profiles')
    .upsert(
      {
        user_id: userId,
        display_name: clean,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  if (profErr) throw profErr;

  // Keep existing leaderboard rows in sync with the updated display name
  const { error: lbErr } = await supabase
    .from('leaderboard_entries')
    .update({ display_name: clean })
    .eq('user_id', userId);
  if (lbErr) throw lbErr;

  return clean;
}

export async function fetchCloudState(userId: string): Promise<{
  progressByDate: Record<string, GameProgress>;
  settings: AppSettings | null;
  settingsUpdatedAt: string | null;
}> {
  const [progRes, settingsRes] = await Promise.all([
    supabase
      .from('puzzle_progress')
      .select(
        'user_id, puzzle_date, values_str, candidates, elapsed_seconds, completed, completed_at, hints_used, mistakes_count, auto_candidates_used, auto_candidates_enabled, auto_eliminated, updated_at'
      )
      .eq('user_id', userId),
    supabase
      .from('user_settings')
      .select(
        'user_id, mistake_mode, auto_remove_candidates, highlight_matching_digits, show_remaining_counts, show_timer, haptics_enabled, updated_at'
      )
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (progRes.error) throw progRes.error;
  if (settingsRes.error) throw settingsRes.error;

  const progressByDate: Record<string, GameProgress> = {};
  for (const row of (progRes.data ?? []) as PuzzleProgressRow[]) {
    progressByDate[row.puzzle_date] = rowToProgress(row);
  }

  const settingsRow = settingsRes.data as UserSettingsRow | null;
  const settings = settingsRow ? settingsRowToApp(settingsRow) : null;
  const settingsUpdatedAt = settingsRow?.updated_at ?? null;

  return { progressByDate, settings, settingsUpdatedAt };
}

export async function upsertProgressRows(
  userId: string,
  progressList: readonly GameProgress[]
): Promise<void> {
  if (progressList.length === 0) return;

  const CHUNK = 50;
  for (let i = 0; i < progressList.length; i += CHUNK) {
    const chunk = progressList.slice(i, i + CHUNK).map((p) => progressToRow(userId, p));
    const { error } = await supabase
      .from('puzzle_progress')
      .upsert(chunk, { onConflict: 'user_id,puzzle_date' });
    if (error) throw error;
  }
}

export async function upsertLeaderboardEntries(
  userId: string,
  displayName: string,
  completedList: readonly GameProgress[]
): Promise<void> {
  const onlyDone = completedList.filter((p) => p.completed);
  if (onlyDone.length === 0) return;

  const cleanName = sanitizeDisplayName(displayName);
  const CHUNK = 50;
  for (let i = 0; i < onlyDone.length; i += CHUNK) {
    const chunk = onlyDone.slice(i, i + CHUNK).map((p) => ({
      puzzle_date: p.date,
      user_id: userId,
      display_name: cleanName,
      elapsed_seconds: Math.max(0, Math.floor(p.elapsedSeconds)),
      hints_used: Math.max(0, Math.floor(p.hintsUsed)),
      mistakes_count: Math.max(0, Math.floor(p.mistakesCount)),
      completed_at: p.completedAt ?? p.updatedAt ?? new Date().toISOString(),
    }));
    const { error } = await supabase
      .from('leaderboard_entries')
      .upsert(chunk, { onConflict: 'puzzle_date,user_id' });
    if (error) throw error;
  }
}

export async function deleteCloudProgress(userId: string, date?: string): Promise<void> {
  let progQuery = supabase.from('puzzle_progress').delete().eq('user_id', userId);
  let lbQuery = supabase.from('leaderboard_entries').delete().eq('user_id', userId);
  if (date) {
    progQuery = progQuery.eq('puzzle_date', date);
    lbQuery = lbQuery.eq('puzzle_date', date);
  }
  const [progRes, lbRes] = await Promise.all([progQuery, lbQuery]);
  if (progRes.error) throw progRes.error;
  if (lbRes.error) throw lbRes.error;
}

export async function upsertCloudSettings(
  userId: string,
  settings: AppSettings,
  updatedAt?: string
): Promise<void> {
  const { error } = await supabase.from('user_settings').upsert(
    {
      user_id: userId,
      mistake_mode: settings.mistakeMode,
      auto_remove_candidates: settings.autoRemoveCandidates,
      highlight_matching_digits: settings.highlightMatchingDigits,
      show_remaining_counts: settings.showRemainingCounts,
      show_timer: settings.showTimer,
      haptics_enabled: settings.hapticsEnabled,
      updated_at: updatedAt ?? new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error) throw error;
}

export async function fetchDailyLeaderboard(
  puzzleDate: string
): Promise<LeaderboardEntry[]> {
  const { data, error } = await supabase
    .from('leaderboard_entries')
    .select(
      'puzzle_date, user_id, display_name, elapsed_seconds, hints_used, mistakes_count, clean_solve, completed_at'
    )
    .eq('puzzle_date', puzzleDate)
    .order('elapsed_seconds', { ascending: true })
    .order('hints_used', { ascending: true })
    .order('mistakes_count', { ascending: true })
    .order('completed_at', { ascending: true })
    .limit(100);

  if (error) throw error;
  return (data ?? []) as LeaderboardEntry[];
}

