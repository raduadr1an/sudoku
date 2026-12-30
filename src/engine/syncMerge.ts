import type { GameProgress } from './types';

function countFilled(values: readonly number[]): number {
  let n = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] !== 0) n++;
  }
  return n;
}

function isCleaner(a: GameProgress, b: GameProgress): boolean {
  const aScore = a.hintsUsed * 1000 + a.mistakesCount;
  const bScore = b.hintsUsed * 1000 + b.mistakesCount;
  return aScore < bScore;
}

function parseIsoMs(iso?: string): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
}

export function progressesMatch(a: GameProgress, b: GameProgress): boolean {
  if (
    a.date !== b.date ||
    a.completed !== b.completed ||
    a.elapsedSeconds !== b.elapsedSeconds ||
    a.hintsUsed !== b.hintsUsed ||
    a.mistakesCount !== b.mistakesCount ||
    a.autoCandidatesUsed !== b.autoCandidatesUsed ||
    Boolean(a.autoCandidatesEnabled) !== Boolean(b.autoCandidatesEnabled) ||
    (a.completedAt ?? null) !== (b.completedAt ?? null)
  ) {
    return false;
  }
  for (let i = 0; i < 81; i++) {
    if (
      a.values[i] !== b.values[i] ||
      a.candidates[i] !== b.candidates[i] ||
      (a.autoEliminated?.[i] ?? 0) !== (b.autoEliminated?.[i] ?? 0)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Deterministic conflict resolution between local and remote progress for the same puzzle date.
 */
export function mergeSingleProgress(
  local: GameProgress,
  remote: GameProgress
): GameProgress {
  // Completed always beats incomplete
  if (local.completed && !remote.completed) return local;
  if (remote.completed && !local.completed) return remote;

  // Both completed: prefer fastest time, then cleaner solve, then earlier completedAt
  if (local.completed && remote.completed) {
    if (local.elapsedSeconds !== remote.elapsedSeconds) {
      return local.elapsedSeconds < remote.elapsedSeconds ? local : remote;
    }
    if (isCleaner(local, remote)) return local;
    if (isCleaner(remote, local)) return remote;
    return parseIsoMs(local.completedAt) <= parseIsoMs(remote.completedAt)
      ? local
      : remote;
  }

  // Neither completed: prefer newer updatedAt, then more filled cells
  const localMs = parseIsoMs(local.updatedAt);
  const remoteMs = parseIsoMs(remote.updatedAt);
  if (localMs !== remoteMs) {
    return localMs > remoteMs ? local : remote;
  }
  const localFilled = countFilled(local.values);
  const remoteFilled = countFilled(remote.values);
  if (localFilled !== remoteFilled) {
    return localFilled > remoteFilled ? local : remote;
  }
  return local.elapsedSeconds >= remote.elapsedSeconds ? local : remote;
}

export interface MergeMapsResult {
  merged: Record<string, GameProgress>;
  toUpload: GameProgress[];
  changedLocally: boolean;
}

/**
 * Merges local progress map with remote progress map.
 * Returns the merged map, rows that need uploading to the cloud, and whether local state changed.
 */
export function mergeProgressMaps(
  localMap: Record<string, GameProgress>,
  remoteMap: Record<string, GameProgress>
): MergeMapsResult {
  const merged: Record<string, GameProgress> = {};
  const toUpload: GameProgress[] = [];
  let changedLocally = false;

  const allDates = new Set<string>([
    ...Object.keys(localMap),
    ...Object.keys(remoteMap),
  ]);

  for (const date of allDates) {
    const local = localMap[date];
    const remote = remoteMap[date];

    if (local && !remote) {
      merged[date] = local;
      toUpload.push(local);
      continue;
    }

    if (!local && remote) {
      merged[date] = remote;
      changedLocally = true;
      continue;
    }

    // Both exist
    const winner = mergeSingleProgress(local, remote);
    merged[date] = winner;

    if (winner === remote && !progressesMatch(local, remote)) {
      changedLocally = true;
    } else if (winner === local && !progressesMatch(local, remote)) {
      toUpload.push(local);
    }
  }

  return { merged, toUpload, changedLocally };
}

