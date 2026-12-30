import { computeAutoCandidates, prunePeerCandidates } from './candidates';
import { clearDigitBit, digitBit, hasDigit, toggleDigitBit } from './geometry';
import type {
  AppSettings,
  BoardSnapshot,
  Digit,
  GameProgress,
  HintResult,
  PuzzleEntry,
} from './types';

const MAX_HISTORY = 200;

export function parseGrid(str81: string): number[] {
  const out = new Array<number>(81);
  for (let i = 0; i < 81; i++) {
    const ch = str81[i];
    out[i] = ch >= '1' && ch <= '9' ? ch.charCodeAt(0) - 48 : 0;
  }
  return out;
}

export function isGivenCell(puzzle: string, cell: number): boolean {
  const ch = puzzle[cell];
  return ch >= '1' && ch <= '9';
}

export function isBoardSolved(values: readonly number[], solution: string): boolean {
  for (let i = 0; i < 81; i++) {
    if (values[i] !== solution.charCodeAt(i) - 48) return false;
  }
  return true;
}

export function createInitialProgress(puzzle: PuzzleEntry): GameProgress {
  return {
    date: puzzle.date,
    values: parseGrid(puzzle.puzzle),
    candidates: new Array<number>(81).fill(0),
    history: [],
    elapsedSeconds: 0,
    completed: false,
    hintsUsed: 0,
    mistakesCount: 0,
    autoCandidatesUsed: false,
    updatedAt: new Date().toISOString(),
  };
}

function pushSnapshot(
  history: readonly BoardSnapshot[],
  values: number[],
  candidates: number[],
  autoEliminated?: number[]
): BoardSnapshot[] {
  const snapshot: BoardSnapshot = {
    values: values.slice(),
    candidates: candidates.slice(),
    ...(autoEliminated ? { autoEliminated: autoEliminated.slice() } : {}),
  };
  const next = [...history, snapshot];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export function getDisplayedCandidates(progress: GameProgress): number[] {
  if (!progress.autoCandidatesEnabled) {
    return progress.candidates;
  }
  const auto = computeAutoCandidates(progress.values);
  const elim = progress.autoEliminated;
  if (!elim) return auto;
  const out = new Array<number>(81);
  for (let i = 0; i < 81; i++) {
    out[i] = auto[i] & ~(elim[i] ?? 0);
  }
  return out;
}

export function toggleAutoCandidatesMode(progress: GameProgress): GameProgress {
  if (progress.completed) return progress;
  const nextEnabled = !progress.autoCandidatesEnabled;
  return {
    ...progress,
    autoCandidatesEnabled: nextEnabled,
    autoEliminated: progress.autoEliminated
      ? progress.autoEliminated.slice()
      : new Array<number>(81).fill(0),
    autoCandidatesUsed: progress.autoCandidatesUsed || nextEnabled,
    updatedAt: new Date().toISOString(),
  };
}

export function placeDigit(
  progress: GameProgress,
  puzzle: PuzzleEntry,
  cell: number,
  digit: Digit,
  settings: AppSettings
): { progress: GameProgress; wasMistake: boolean; justCompleted: boolean } {
  if (progress.completed || isGivenCell(puzzle.puzzle, cell)) {
    return { progress, wasMistake: false, justCompleted: false };
  }

  const prevValue = progress.values[cell];
  // Tapping the same digit toggles it off (convenient mobile behavior)
  if (prevValue === digit) {
    return {
      progress: eraseCell(progress, puzzle, cell),
      wasMistake: false,
      justCompleted: false,
    };
  }

  const nextValues = progress.values.slice();
  nextValues[cell] = digit;

  const nextCandidates = settings.autoRemoveCandidates
    ? prunePeerCandidates(progress.candidates, cell, digit)
    : (() => {
        const c = progress.candidates.slice();
        c[cell] = 0;
        return c;
      })();

  const expected = puzzle.solution.charCodeAt(cell) - 48;
  const wasMistake = digit !== expected;
  const justCompleted = isBoardSolved(nextValues, puzzle.solution);
  const now = new Date().toISOString();

  return {
    progress: {
      ...progress,
      values: nextValues,
      candidates: nextCandidates,
      history: pushSnapshot(
        progress.history,
        progress.values,
        progress.candidates,
        progress.autoEliminated
      ),
      mistakesCount: wasMistake ? progress.mistakesCount + 1 : progress.mistakesCount,
      completed: justCompleted,
      completedAt: justCompleted ? now : progress.completedAt,
      updatedAt: now,
    },
    wasMistake,
    justCompleted,
  };
}

export function toggleCandidate(
  progress: GameProgress,
  puzzle: PuzzleEntry,
  cell: number,
  digit: Digit
): GameProgress {
  if (progress.completed || isGivenCell(puzzle.puzzle, cell) || progress.values[cell] !== 0) {
    return progress;
  }

  if (progress.autoCandidatesEnabled) {
    const autoMask = computeAutoCandidates(progress.values)[cell];
    if (!hasDigit(autoMask, digit)) {
      return progress;
    }
    const prevElim = progress.autoEliminated ?? new Array<number>(81).fill(0);
    const nextElim = prevElim.slice();
    nextElim[cell] = toggleDigitBit(nextElim[cell], digit);
    return {
      ...progress,
      autoEliminated: nextElim,
      history: pushSnapshot(progress.history, progress.values, progress.candidates, prevElim),
      updatedAt: new Date().toISOString(),
    };
  }

  const nextCandidates = progress.candidates.slice();
  nextCandidates[cell] = toggleDigitBit(nextCandidates[cell], digit);

  return {
    ...progress,
    candidates: nextCandidates,
    history: pushSnapshot(
      progress.history,
      progress.values,
      progress.candidates,
      progress.autoEliminated
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function eraseCell(
  progress: GameProgress,
  puzzle: PuzzleEntry,
  cell: number
): GameProgress {
  if (progress.completed || isGivenCell(puzzle.puzzle, cell)) {
    return progress;
  }
  const hasAutoElim = Boolean(progress.autoCandidatesEnabled && progress.autoEliminated?.[cell]);
  if (progress.values[cell] === 0 && progress.candidates[cell] === 0 && !hasAutoElim) {
    return progress;
  }

  const nextValues = progress.values.slice();
  const nextCandidates = progress.candidates.slice();
  const prevElim = progress.autoEliminated;
  const nextElim = prevElim ? prevElim.slice() : undefined;

  if (nextValues[cell] !== 0) {
    nextValues[cell] = 0;
    if (nextElim) nextElim[cell] = 0;
  } else if (progress.autoCandidatesEnabled && nextElim && nextElim[cell] !== 0) {
    nextElim[cell] = 0;
  } else {
    nextCandidates[cell] = 0;
  }

  return {
    ...progress,
    values: nextValues,
    candidates: nextCandidates,
    ...(nextElim ? { autoEliminated: nextElim } : {}),
    history: pushSnapshot(progress.history, progress.values, progress.candidates, prevElim),
    updatedAt: new Date().toISOString(),
  };
}

export function fillAutoCandidates(progress: GameProgress): GameProgress {
  if (progress.completed) return progress;
  const computed = computeAutoCandidates(progress.values);
  return {
    ...progress,
    candidates: computed,
    history: pushSnapshot(
      progress.history,
      progress.values,
      progress.candidates,
      progress.autoEliminated
    ),
    autoCandidatesUsed: true,
    updatedAt: new Date().toISOString(),
  };
}

export function recordHintRevealed(progress: GameProgress): GameProgress {
  if (progress.completed) return progress;
  return {
    ...progress,
    hintsUsed: progress.hintsUsed + 1,
    updatedAt: new Date().toISOString(),
  };
}

export function applyHintToBoard(
  progress: GameProgress,
  puzzle: PuzzleEntry,
  hint: HintResult,
  settings: AppSettings,
  alreadyCounted = false
): { progress: GameProgress; justCompleted: boolean } {
  if (progress.completed) {
    return { progress, justCompleted: false };
  }
  const nextHintsUsed = alreadyCounted ? progress.hintsUsed : progress.hintsUsed + 1;

  if (hint.category === 'mistake') {
    if (hint.technique === 'Candidate Warning') {
      if (progress.autoCandidatesEnabled) {
        return {
          progress: {
            ...progress,
            autoEliminated: new Array<number>(81).fill(0),
            history: pushSnapshot(
              progress.history,
              progress.values,
              progress.candidates,
              progress.autoEliminated
            ),
            hintsUsed: nextHintsUsed,
            updatedAt: new Date().toISOString(),
          },
          justCompleted: false,
        };
      }
      const auto = computeAutoCandidates(progress.values);
      return {
        progress: {
          ...progress,
          candidates: auto,
          history: pushSnapshot(
            progress.history,
            progress.values,
            progress.candidates,
            progress.autoEliminated
          ),
          hintsUsed: nextHintsUsed,
          updatedAt: new Date().toISOString(),
        },
        justCompleted: false,
      };
    }

    const nextValues = progress.values.slice();
    for (const cell of hint.targetCells) {
      if (!isGivenCell(puzzle.puzzle, cell)) {
        nextValues[cell] = 0;
      }
    }
    return {
      progress: {
        ...progress,
        values: nextValues,
        history: pushSnapshot(
          progress.history,
          progress.values,
          progress.candidates,
          progress.autoEliminated
        ),
        hintsUsed: nextHintsUsed,
        updatedAt: new Date().toISOString(),
      },
      justCompleted: false,
    };
  }

  if (hint.category === 'placement' && hint.placement) {
    const res = placeDigit(
      progress,
      puzzle,
      hint.placement.cell,
      hint.placement.digit,
      settings
    );
    return {
      progress: {
        ...res.progress,
        hintsUsed: nextHintsUsed,
      },
      justCompleted: res.justCompleted,
    };
  }

  if (hint.category === 'elimination' && hint.eliminations) {
    if (progress.autoCandidatesEnabled) {
      const prevElim = progress.autoEliminated ?? new Array<number>(81).fill(0);
      const nextElim = prevElim.slice();
      for (const elim of hint.eliminations) {
        let mask = nextElim[elim.cell] ?? 0;
        for (const d of elim.digits) {
          mask |= digitBit(d);
        }
        nextElim[elim.cell] = mask;
      }
      return {
        progress: {
          ...progress,
          autoEliminated: nextElim,
          history: pushSnapshot(
            progress.history,
            progress.values,
            progress.candidates,
            prevElim
          ),
          hintsUsed: nextHintsUsed,
          updatedAt: new Date().toISOString(),
        },
        justCompleted: false,
      };
    }

    // If affected cells have no pencil marks yet, seed with auto-candidates
    // so the player clearly sees the elimination applied.
    const needsSeed = hint.eliminations.some((e) => progress.candidates[e.cell] === 0);
    const nextCandidates = needsSeed
      ? computeAutoCandidates(progress.values)
      : progress.candidates.slice();

    for (const elim of hint.eliminations) {
      let mask = nextCandidates[elim.cell];
      for (const d of elim.digits) {
        mask = clearDigitBit(mask, d);
      }
      nextCandidates[elim.cell] = mask;
    }

    return {
      progress: {
        ...progress,
        candidates: nextCandidates,
        history: pushSnapshot(
          progress.history,
          progress.values,
          progress.candidates,
          progress.autoEliminated
        ),
        hintsUsed: nextHintsUsed,
        updatedAt: new Date().toISOString(),
      },
      justCompleted: false,
    };
  }

  return { progress, justCompleted: false };
}

export function undoMove(progress: GameProgress): GameProgress {
  if (progress.completed || progress.history.length === 0) return progress;
  const prev = progress.history[progress.history.length - 1];
  return {
    ...progress,
    values: prev.values.slice(),
    candidates: prev.candidates.slice(),
    ...(prev.autoEliminated ? { autoEliminated: prev.autoEliminated.slice() } : {}),
    history: progress.history.slice(0, -1),
    updatedAt: new Date().toISOString(),
  };
}

export function getRemainingDigitCounts(values: readonly number[]): Record<Digit, number> {
  const counts: Record<Digit, number> = {
    1: 9,
    2: 9,
    3: 9,
    4: 9,
    5: 9,
    6: 9,
    7: 9,
    8: 9,
    9: 9,
  };
  for (let i = 0; i < 81; i++) {
    const v = values[i];
    if (v >= 1 && v <= 9) {
      counts[v as Digit] = Math.max(0, counts[v as Digit] - 1);
    }
  }
  return counts;
}

export function getFillProgress(
  values: readonly number[],
  puzzle: string
): { filled: number; totalEmpty: number; ratio: number } {
  let totalEmpty = 0;
  let filled = 0;
  for (let i = 0; i < 81; i++) {
    if (!isGivenCell(puzzle, i)) {
      totalEmpty++;
      if (values[i] !== 0) filled++;
    }
  }
  return {
    filled,
    totalEmpty,
    ratio: totalEmpty > 0 ? filled / totalEmpty : 1,
  };
}

export function hasAnyProgress(progress: GameProgress | undefined, puzzle: PuzzleEntry): boolean {
  if (!progress) return false;
  if (
    progress.completed ||
    progress.elapsedSeconds > 0 ||
    progress.hintsUsed > 0 ||
    progress.autoCandidatesEnabled
  ) {
    return true;
  }
  for (let i = 0; i < 81; i++) {
    if (
      !isGivenCell(puzzle.puzzle, i) &&
      (progress.values[i] !== 0 ||
        progress.candidates[i] !== 0 ||
        (progress.autoEliminated?.[i] ?? 0) !== 0)
    ) {
      return true;
    }
  }
  return false;
}

export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

