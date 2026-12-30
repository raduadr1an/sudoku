import rawPuzzles from './nyt-hard-puzzles.json';
import type { GameProgress, PuzzleEntry, PuzzleTuple } from '../engine/types';

function countClues(puzzle: string): number {
  let count = 0;
  for (let i = 0; i < puzzle.length; i++) {
    const ch = puzzle[i];
    if (ch >= '1' && ch <= '9') count++;
  }
  return count;
}

export function tupleToEntry(
  tuple: PuzzleTuple,
  source: 'archive' | 'live' = 'archive'
): PuzzleEntry {
  const [date, puzzle, solution] = tuple;
  return {
    date,
    puzzle,
    solution,
    clueCount: countClues(puzzle),
    source,
  };
}

export const BUNDLED_PUZZLES: PuzzleEntry[] = (rawPuzzles as PuzzleTuple[]).map((t) =>
  tupleToEntry(t, 'archive')
);

export function mergePuzzles(
  bundled: readonly PuzzleEntry[],
  synced: readonly PuzzleEntry[]
): PuzzleEntry[] {
  const map = new Map<string, PuzzleEntry>();
  for (const p of bundled) map.set(p.date, p);
  for (const p of synced) map.set(p.date, p);
  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}

export function getLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function parseIsoDateParts(isoDate: string): { year: number; month: number; day: number } {
  const [year, month, day] = isoDate.split('-').map(Number);
  return { year, month: month - 1, day };
}

export function formatDisplayDate(isoDate: string, style: 'long' | 'medium' | 'short' = 'medium'): string {
  const { year, month, day } = parseIsoDateParts(isoDate);
  const dt = new Date(year, month, day);
  if (Number.isNaN(dt.getTime())) return isoDate;
  if (style === 'short') {
    return `${SHORT_MONTH_NAMES[month]} ${day}, ${year}`;
  }
  if (style === 'long') {
    return `${DAY_NAMES[dt.getDay()]}, ${MONTH_NAMES[month]} ${day}, ${year}`;
  }
  return `${MONTH_NAMES[month]} ${day}, ${year}`;
}

export function getDayOfWeek(isoDate: string): string {
  const { year, month, day } = parseIsoDateParts(isoDate);
  const dt = new Date(year, month, day);
  return Number.isNaN(dt.getTime()) ? '' : DAY_NAMES[dt.getDay()];
}

export function getMonthTitle(year: number, monthIndex: number): string {
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}

export interface CalendarCell {
  isoDate: string | null;
  day: number | null;
}

/**
 * Builds a Sun–Sat calendar matrix (flat array with length multiple of 7) for the given month.
 */
export function getMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1).getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: CalendarCell[] = [];

  for (let i = 0; i < firstDay; i++) {
    cells.push({ isoDate: null, day: null });
  }
  const mm = String(monthIndex + 1).padStart(2, '0');
  for (let d = 1; d <= daysInMonth; d++) {
    const dd = String(d).padStart(2, '0');
    cells.push({ isoDate: `${year}-${mm}-${dd}`, day: d });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ isoDate: null, day: null });
  }
  return cells;
}

export function pickRandomUnsolved(
  puzzles: readonly PuzzleEntry[],
  progressByDate: Record<string, GameProgress>,
  excludeDate?: string
): PuzzleEntry | null {
  const candidates = puzzles.filter(
    (p) => p.date !== excludeDate && !progressByDate[p.date]?.completed
  );
  if (candidates.length === 0) return puzzles[0] ?? null;
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx];
}

export function getAvailableYears(puzzles: readonly PuzzleEntry[]): number[] {
  const set = new Set<number>();
  for (const p of puzzles) {
    const y = Number(p.date.slice(0, 4));
    if (!Number.isNaN(y)) set.add(y);
  }
  return Array.from(set).sort((a, b) => b - a);
}

