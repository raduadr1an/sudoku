import { getLocalIsoDate } from '../data/puzzles';
import { solvePuzzle } from '../engine/solver';
import type { PuzzleEntry } from '../engine/types';

const NYT_HARD_URL = 'https://www.nytimes.com/puzzles/sudoku/hard';
const GITHUB_RAW_BASE =
  'https://raw.githubusercontent.com/Abbe98/nyt-sudoku-scraper/master/sudoku';

function countClues(puzzle: string): number {
  let count = 0;
  for (let i = 0; i < puzzle.length; i++) {
    const ch = puzzle[i];
    if (ch >= '1' && ch <= '9') count++;
  }
  return count;
}

/**
 * Extracts a balanced JSON object starting at `startIndex` (which must point to '{').
 */
function extractJsonObject(text: string, startIndex: number): string | null {
  if (text[startIndex] !== '{') return null;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return text.slice(startIndex, i + 1);
      }
    }
  }
  return null;
}

export function parseNytHtml(html: string): PuzzleEntry | null {
  const marker = 'window.gameData = ';
  const idx = html.indexOf(marker);
  if (idx === -1) return null;

  const jsonStart = html.indexOf('{', idx + marker.length);
  if (jsonStart === -1) return null;

  const jsonStr = extractJsonObject(html, jsonStart);
  if (!jsonStr) return null;

  let data: any;
  try {
    data = JSON.parse(jsonStr);
  } catch {
    return null;
  }

  const hard = data?.hard;
  const printDate = hard?.print_date;
  const puzzleArr = hard?.puzzle_data?.puzzle;
  const solutionArr = hard?.puzzle_data?.solution;

  if (
    typeof printDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(printDate) ||
    !Array.isArray(puzzleArr) ||
    puzzleArr.length !== 81 ||
    !Array.isArray(solutionArr) ||
    solutionArr.length !== 81
  ) {
    return null;
  }

  const puzzle = puzzleArr.map((n: unknown) => {
    const v = Number(n);
    return v >= 1 && v <= 9 ? String(v) : '0';
  }).join('');
  const solution = solutionArr.map((n: unknown) => String(Number(n))).join('');

  if (!/^[0-9]{81}$/.test(puzzle) || !/^[1-9]{81}$/.test(solution)) {
    return null;
  }

  const check = solvePuzzle(puzzle);
  if (!check.valid || !check.unique || check.solution !== solution) {
    return null;
  }

  return {
    date: printDate,
    puzzle,
    solution,
    clueCount: countClues(puzzle),
    source: 'live',
  };
}

export function parseSdkText(text: string, date: string): PuzzleEntry | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length !== 9) return null;

  let puzzle = '';
  for (const line of lines) {
    if (line.length !== 9) return null;
    for (const ch of line) {
      if (ch === '.' || ch === '0') puzzle += '0';
      else if (ch >= '1' && ch <= '9') puzzle += ch;
      else return null;
    }
  }

  const check = solvePuzzle(puzzle);
  if (!check.valid || !check.unique || !check.solution) {
    return null;
  }

  return {
    date,
    puzzle,
    solution: check.solution,
    clueCount: countClues(puzzle),
    source: 'live',
  };
}

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export interface SyncResult {
  added: PuzzleEntry[];
  status: 'updated' | 'up_to_date' | 'offline';
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export async function syncLatestNytHard(
  existingDates: Set<string>,
  targetDate: string = getLocalIsoDate()
): Promise<SyncResult> {
  const candidateDates = [
    targetDate,
    shiftIsoDate(targetDate, -1),
    shiftIsoDate(targetDate, -2),
  ];
  const missing = candidateDates.filter((d) => !existingDates.has(d));
  if (missing.length === 0) {
    return { added: [], status: 'up_to_date' };
  }

  const added: PuzzleEntry[] = [];
  const foundDates = new Set<string>(existingDates);
  let sawReachableResponse = false;

  // Primary: live NYT Sudoku HTML (works natively on iOS/Android; web may hit CORS)
  try {
    const resp = await fetchWithTimeout(NYT_HARD_URL);
    if (resp.ok) {
      sawReachableResponse = true;
      const html = await resp.text();
      const parsed = parseNytHtml(html);
      if (parsed && !foundDates.has(parsed.date)) {
        added.push(parsed);
        foundDates.add(parsed.date);
      }
    }
  } catch {
    // Fall through to GitHub archive raw files
  }

  // Fallback: CORS-friendly GitHub archive raw .sdk files for any still-missing recent dates
  const stillMissing = missing.filter((d) => !foundDates.has(d));
  for (const dateStr of stillMissing) {
    try {
      const sdkUrl = `${GITHUB_RAW_BASE}/nyt-hard-${dateStr}.sdk`;
      const resp = await fetchWithTimeout(sdkUrl);
      if (resp.ok) {
        sawReachableResponse = true;
        const text = await resp.text();
        const parsed = parseSdkText(text, dateStr);
        if (parsed && !foundDates.has(parsed.date)) {
          added.push(parsed);
          foundDates.add(parsed.date);
        }
      } else if (resp.status === 404) {
        sawReachableResponse = true;
      }
    } catch {
      // Continue trying remaining dates
    }
  }

  if (added.length > 0) {
    return { added, status: 'updated' };
  }
  return { added: [], status: sawReachableResponse ? 'up_to_date' : 'offline' };
}

