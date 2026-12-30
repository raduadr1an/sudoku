export type Digit = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type MistakeMode = 'conflicts' | 'solution' | 'none';

export type ThemePreference = 'system' | 'light' | 'dark';

export type PuzzleTuple = [date: string, puzzle: string, solution: string];

export interface PuzzleEntry {
  date: string; // YYYY-MM-DD
  puzzle: string; // 81 chars, '0' for empty, '1'-'9' for givens
  solution: string; // 81 chars, '1'-'9'
  clueCount: number;
  source: 'archive' | 'live';
}

export interface BoardSnapshot {
  values: number[]; // length 81, 0..9
  candidates: number[]; // length 81, 9-bit masks (bit 1 << (d - 1))
  autoEliminated?: number[]; // length 81, masks eliminated while auto-candidates mode is on
}

export interface GameProgress {
  date: string;
  values: number[];
  candidates: number[];
  autoCandidatesEnabled?: boolean;
  autoEliminated?: number[];
  history: BoardSnapshot[];
  elapsedSeconds: number;
  completed: boolean;
  completedAt?: string; // ISO timestamp
  hintsUsed: number;
  mistakesCount: number;
  autoCandidatesUsed: boolean;
  updatedAt: string; // ISO timestamp
}

export interface AppSettings {
  theme: ThemePreference;
  mistakeMode: MistakeMode;
  autoRemoveCandidates: boolean;
  highlightMatchingDigits: boolean;
  showRemainingCounts: boolean;
  showTimer: boolean;
  hapticsEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  mistakeMode: 'conflicts',
  autoRemoveCandidates: true,
  highlightMatchingDigits: true,
  showRemainingCounts: true,
  showTimer: true,
  hapticsEnabled: true,
};

export type HintTechnique =
  | 'Mistake Detected'
  | 'Candidate Warning'
  | 'Naked Single'
  | 'Hidden Single'
  | 'Pointing Pair'
  | 'Pointing Triple'
  | 'Box-Line Reduction'
  | 'Naked Pair'
  | 'Naked Triple'
  | 'Hidden Pair'
  | 'Hidden Triple'
  | 'X-Wing'
  | 'Guided Deduction';

export interface CandidateElimination {
  cell: number;
  digits: Digit[];
}

export interface HintResult {
  technique: HintTechnique;
  category: 'mistake' | 'placement' | 'elimination';
  nudgeText: string;
  explanationText: string;
  focusUnitCells: number[]; // softly highlighted house/context cells
  causeCells: number[]; // cells forming the pattern / evidence
  targetCells: number[]; // cells where placement or elimination happens
  placement?: { cell: number; digit: Digit };
  eliminations?: CandidateElimination[];
}

export interface TimeBucket {
  label: string;
  count: number;
  minSeconds: number;
  maxSeconds: number; // Infinity for top bucket
}

export interface RecentSolve {
  date: string;
  elapsedSeconds: number;
  completedAt: string;
  hintsUsed: number;
  mistakesCount: number;
  clean: boolean;
}

export interface StatsSummary {
  totalSolved: number;
  totalInProgress: number;
  totalArchiveCount: number;
  completionRate: number; // 0..1
  currentStreak: number;
  longestStreak: number;
  bestTimeSeconds: number | null;
  averageTimeSeconds: number | null;
  cleanSolves: number;
  timeDistribution: TimeBucket[];
  recentSolves: RecentSolve[];
}

