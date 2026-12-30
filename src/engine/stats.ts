import { hasAnyProgress } from './board';
import type { GameProgress, PuzzleEntry, RecentSolve, StatsSummary, TimeBucket } from './types';

function isoToDayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeStats(
  progressByDate: Record<string, GameProgress>,
  totalArchiveCount: number,
  now: Date = new Date(),
  puzzleByDate?: Map<string, PuzzleEntry>
): StatsSummary {
  const entries = Object.values(progressByDate);
  const completed = entries.filter((p) => p.completed);
  const inProgress = entries.filter((p) => {
    if (p.completed) return false;
    const puzzle = puzzleByDate?.get(p.date);
    if (puzzle) return hasAnyProgress(p, puzzle);
    return (
      p.elapsedSeconds > 0 ||
      p.history.length > 0 ||
      p.hintsUsed > 0 ||
      p.mistakesCount > 0 ||
      Boolean(p.autoCandidatesEnabled) ||
      p.candidates.some((c) => c !== 0) ||
      Boolean(p.autoEliminated?.some((c) => c !== 0))
    );
  });

  const times = completed.map((p) => p.elapsedSeconds).filter((t) => t >= 0);
  const bestTimeSeconds = times.length > 0 ? Math.min(...times) : null;
  const averageTimeSeconds =
    times.length > 0
      ? Math.round(times.reduce((sum, t) => sum + t, 0) / times.length)
      : null;

  const cleanSolves = completed.filter(
    (p) => p.hintsUsed === 0 && p.mistakesCount === 0
  ).length;

  // Daily play streaks based on unique local calendar days with >= 1 solve
  const solveDayNums = new Set<number>();
  for (const p of completed) {
    const stamp = p.completedAt ?? p.updatedAt;
    const dt = new Date(stamp);
    const iso = Number.isNaN(dt.getTime()) ? p.date : toLocalIsoDate(dt);
    solveDayNums.add(isoToDayNumber(iso));
  }

  const sortedDays = Array.from(solveDayNums).sort((a, b) => a - b);
  let longestStreak = 0;
  let running = 0;
  for (let i = 0; i < sortedDays.length; i++) {
    if (i === 0 || sortedDays[i] === sortedDays[i - 1] + 1) {
      running++;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
  }

  const todayNum = isoToDayNumber(toLocalIsoDate(now));
  let currentStreak = 0;
  let cursor = solveDayNums.has(todayNum)
    ? todayNum
    : solveDayNums.has(todayNum - 1)
      ? todayNum - 1
      : null;
  if (cursor !== null) {
    while (solveDayNums.has(cursor)) {
      currentStreak++;
      cursor--;
    }
  }

  const timeDistribution: TimeBucket[] = [
    { label: '<10m', count: 0, minSeconds: 0, maxSeconds: 600 },
    { label: '10–20m', count: 0, minSeconds: 600, maxSeconds: 1200 },
    { label: '20–30m', count: 0, minSeconds: 1200, maxSeconds: 1800 },
    { label: '30–45m', count: 0, minSeconds: 1800, maxSeconds: 2700 },
    { label: '45m+', count: 0, minSeconds: 2700, maxSeconds: Infinity },
  ];

  for (const t of times) {
    for (const bucket of timeDistribution) {
      if (t >= bucket.minSeconds && t < bucket.maxSeconds) {
        bucket.count++;
        break;
      }
    }
  }

  const recentSolves: RecentSolve[] = completed
    .map((p) => ({
      date: p.date,
      elapsedSeconds: p.elapsedSeconds,
      completedAt: p.completedAt ?? p.updatedAt,
      hintsUsed: p.hintsUsed,
      mistakesCount: p.mistakesCount,
      clean: p.hintsUsed === 0 && p.mistakesCount === 0,
    }))
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
    .slice(0, 15);

  return {
    totalSolved: completed.length,
    totalInProgress: inProgress.length,
    totalArchiveCount,
    completionRate: totalArchiveCount > 0 ? completed.length / totalArchiveCount : 0,
    currentStreak,
    longestStreak,
    bestTimeSeconds,
    averageTimeSeconds,
    cleanSolves,
    timeDistribution,
    recentSolves,
  };
}

