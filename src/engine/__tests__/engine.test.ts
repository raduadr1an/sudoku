import { describe, expect, it } from 'vitest';
import rawPuzzles from '../../data/nyt-hard-puzzles.json';
import {
  applyHintToBoard,
  createInitialProgress,
  eraseCell,
  fillAutoCandidates,
  getDisplayedCandidates,
  parseGrid,
  placeDigit,
  recordHintRevealed,
  toggleAutoCandidatesMode,
  toggleCandidate,
  undoMove,
} from '../board';
import {
  computeAutoCandidates,
  getVisibleErrorCells,
  prunePeerCandidates,
} from '../candidates';
import { BOXES, cellBox, digitBit, digitsToMask, hasDigit } from '../geometry';
import { findNextHint } from '../hints';
import { solvePuzzle } from '../solver';
import { computeStats } from '../stats';
import { DEFAULT_SETTINGS, type GameProgress, type PuzzleEntry, type PuzzleTuple } from '../types';

const puzzles = rawPuzzles as PuzzleTuple[];

function makeEntry(tuple: PuzzleTuple): PuzzleEntry {
  const [date, puzzle, solution] = tuple;
  return {
    date,
    puzzle,
    solution,
    clueCount: puzzle.split('').filter((c) => c >= '1' && c <= '9').length,
    source: 'archive',
  };
}

describe('Bundled NYT Hard Archive', () => {
  it('contains >= 1,300 valid unique NYT Hard puzzles', () => {
    expect(puzzles.length).toBeGreaterThanOrEqual(1300);

    for (const [date, puzzle, solution] of puzzles) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(puzzle).toMatch(/^[0-9]{81}$/);
      expect(solution).toMatch(/^[1-9]{81}$/);
    }
  });

  it('matches TS solver unique solution on sampled puzzles across all years', () => {
    const indices = [0, 100, 400, 800, puzzles.length - 1];
    for (const idx of indices) {
      const [, puzzle, solution] = puzzles[idx];
      const res = solvePuzzle(puzzle);
      expect(res.valid).toBe(true);
      expect(res.unique).toBe(true);
      expect(res.solution).toBe(solution);
    }
  });
});

describe('Candidates & Mistake Checking', () => {
  it('computes legal auto-candidates and prunes peer candidates on placement', () => {
    const entry = makeEntry(puzzles[0]);
    const values = parseGrid(entry.puzzle);
    const auto = computeAutoCandidates(values);

    for (let i = 0; i < 81; i++) {
      if (values[i] !== 0) {
        expect(auto[i]).toBe(0);
      } else {
        const expectedDigit = Number(entry.solution[i]);
        expect(hasDigit(auto[i], expectedDigit)).toBe(true);
      }
    }

    const emptyIdx = values.findIndex((v) => v === 0);
    const solDigit = Number(entry.solution[emptyIdx]);
    const pruned = prunePeerCandidates(auto, emptyIdx, solDigit);
    expect(pruned[emptyIdx]).toBe(0);
    // Same row peer must lose solDigit
    const rowPeer = Math.floor(emptyIdx / 9) * 9 + ((emptyIdx % 9) === 0 ? 1 : 0);
    expect(hasDigit(pruned[rowPeer], solDigit)).toBe(false);
  });

  it('respects all 3 mistake checking modes (conflicts, solution, none)', () => {
    const entry = makeEntry(puzzles[0]);
    const values = parseGrid(entry.puzzle);
    const emptyIdx = values.findIndex((v) => v === 0);
    const row = Math.floor(emptyIdx / 9);
    const solDigit = Number(entry.solution[emptyIdx]);

    // Pick a wrong digit that doesn't collide in row/col/box if possible, or verify conflict mode
    let duplicateInRow = 0;
    for (let c = 0; c < 9; c++) {
      const v = values[row * 9 + c];
      if (v !== 0 && v !== solDigit) {
        duplicateInRow = v;
        break;
      }
    }
    expect(duplicateInRow).toBeGreaterThan(0);

    const conflictValues = values.slice();
    conflictValues[emptyIdx] = duplicateInRow;
    expect(getVisibleErrorCells(conflictValues, entry.solution, 'conflicts').has(emptyIdx)).toBe(true);
    expect(getVisibleErrorCells(conflictValues, entry.solution, 'solution').has(emptyIdx)).toBe(true);
    expect(getVisibleErrorCells(conflictValues, entry.solution, 'none').size).toBe(0);
  });
});

describe('Logical Hint Solver', () => {
  it('flags mistakes before suggesting logical deductions', () => {
    const entry = makeEntry(puzzles[0]);
    const values = parseGrid(entry.puzzle);
    const emptyIdx = values.findIndex((v) => v === 0);
    const solDigit = Number(entry.solution[emptyIdx]);
    values[emptyIdx] = solDigit === 9 ? 1 : solDigit + 1;

    const hint = findNextHint(values, new Array(81).fill(0), entry.solution);
    expect(hint).not.toBeNull();
    expect(hint!.technique).toBe('Mistake Detected');
    expect(hint!.category).toBe('mistake');
    expect(hint!.targetCells).toContain(emptyIdx);
  });

  it('detects Pointing Pair elimination deterministically', () => {
    const fixedSol =
      '123456789' +
      '456789123' +
      '789123456' +
      '234567891' +
      '567891234' +
      '891234567' +
      '345678912' +
      '678912345' +
      '912345678';
    const values = new Array<number>(81).fill(0);
    const cands = new Array<number>(81).fill(
      digitsToMask([1, 2, 3, 4, 5, 6, 7, 8, 9])
    );
    // Restrict digit 1 in Box 0 to R1C1 (0) and R1C2 (1) so it eliminates 1 from R1C4..R1C9
    cands[2] &= ~digitBit(1);
    for (const i of [9, 10, 11, 18, 19, 20]) {
      cands[i] &= ~digitBit(1);
    }

    const hint = findNextHint(values, cands, fixedSol);
    expect(hint).not.toBeNull();
    expect(hint!.technique).toBe('Pointing Pair');
    expect(hint!.causeCells).toEqual([0, 1]);
    expect(hint!.targetCells).toEqual([3, 4, 5, 6, 7, 8]);
  });

  it('includes the cell box in Naked Single focusUnitCells', () => {
    const fixedSol =
      '123456789' +
      '456789123' +
      '789123456' +
      '234567891' +
      '567891234' +
      '891234567' +
      '345678912' +
      '678912345' +
      '912345678';
    const values = parseGrid(fixedSol);
    values[0] = 0; // Single empty cell at R1C1 (Box 0)

    const hint = findNextHint(values, new Array<number>(81).fill(0), fixedSol);
    expect(hint).not.toBeNull();
    expect(hint!.technique).toBe('Naked Single');
    expect(hint!.placement).toEqual({ cell: 0, digit: 1 });
    for (const bCell of BOXES[cellBox(0)]) {
      expect(hint!.focusUnitCells).toContain(bCell);
    }
    expect(new Set(hint!.focusUnitCells).size).toBe(21);
  });

  it('counts hint once across Explain Why and Apply', () => {
    const entry = makeEntry(puzzles[0]);
    let prog = createInitialProgress(entry);
    const hint = findNextHint(prog.values, prog.candidates, entry.solution);
    expect(hint).not.toBeNull();
    expect(hint!.category).not.toBe('mistake');

    prog = recordHintRevealed(prog);
    expect(prog.hintsUsed).toBe(1);

    const applied = applyHintToBoard(prog, entry, hint!, DEFAULT_SETTINGS, true);
    expect(applied.progress.hintsUsed).toBe(1);
  });

  it('solves 5 real NYT Hard puzzles step-by-step using only hints', () => {
    const sampleIndices = [0, 50, 200, 500, 900];
    for (const idx of sampleIndices) {
      const entry = makeEntry(puzzles[idx]);
      let prog = createInitialProgress(entry);
      prog = fillAutoCandidates(prog);

      let steps = 0;
      while (!prog.completed && steps < 400) {
        const hint = findNextHint(prog.values, prog.candidates, entry.solution);
        expect(hint).not.toBeNull();
        expect(hint!.category).not.toBe('mistake');
        const applied = applyHintToBoard(prog, entry, hint!, DEFAULT_SETTINGS);
        prog = applied.progress;
        steps++;
      }

      expect(prog.completed).toBe(true);
      expect(prog.values.join('')).toBe(entry.solution);
    }
  });
});

describe('Board Actions, Undo & Stats', () => {
  it('supports undo, completion detection, and stats/streaks', () => {
    const entry = makeEntry(puzzles[0]);
    let prog = createInitialProgress(entry);

    const emptyIdx = prog.values.findIndex((v) => v === 0);
    const solDigit = Number(entry.solution[emptyIdx]) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

    const placed = placeDigit(prog, entry, emptyIdx, solDigit, DEFAULT_SETTINGS);
    expect(placed.progress.values[emptyIdx]).toBe(solDigit);
    expect(placed.wasMistake).toBe(false);

    const undone = undoMove(placed.progress);
    expect(undone.values[emptyIdx]).toBe(0);

    // Fill entire board except last cell, then complete
    let cur = createInitialProgress(entry);
    const empties = cur.values
      .map((v, i) => (v === 0 ? i : -1))
      .filter((i) => i !== -1);
    for (const i of empties) {
      const d = Number(entry.solution[i]) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
      cur = placeDigit(cur, entry, i, d, DEFAULT_SETTINGS).progress;
    }
    expect(cur.completed).toBe(true);

    const now = new Date('2026-12-30T12:00:00');
    const makeDone = (date: string, completedAt: string, secs: number, hints = 0, mistakes = 0): GameProgress => ({
      ...cur,
      date,
      completedAt,
      elapsedSeconds: secs,
      hintsUsed: hints,
      mistakesCount: mistakes,
      updatedAt: completedAt,
    });

    const stats = computeStats(
      {
        '2026-12-30': makeDone('2026-12-30', '2026-12-30T09:00:00', 540, 0, 0),
        '2026-12-29': makeDone('2026-12-29', '2026-12-29T10:00:00', 780, 1, 0),
        '2026-12-28': makeDone('2026-12-28', '2026-12-28T11:00:00', 1500, 0, 2),
      },
      puzzles.length,
      now
    );

    expect(stats.totalSolved).toBe(3);
    expect(stats.currentStreak).toBe(3);
    expect(stats.longestStreak).toBe(3);
    expect(stats.bestTimeSeconds).toBe(540);
    expect(stats.cleanSolves).toBe(1);
    expect(stats.timeDistribution[0].count).toBe(1); // <10m
    expect(stats.timeDistribution[1].count).toBe(1); // 10-20m
    expect(stats.timeDistribution[2].count).toBe(1); // 20-30m
  });

  it('toggles auto-candidates mode on/off, prunes on placement, supports eliminations and undo', () => {
    const entry = makeEntry(puzzles[0]);
    const initial = createInitialProgress(entry);
    const emptyIdx = initial.values.findIndex((v) => v === 0);
    const solDigit = Number(entry.solution[emptyIdx]) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

    // OFF by default: displayed candidates are empty
    expect(getDisplayedCandidates(initial)[emptyIdx]).toBe(0);

    // Toggle ON: legal candidates appear
    let on = toggleAutoCandidatesMode(initial);
    expect(on.autoCandidatesEnabled).toBe(true);
    expect(on.autoCandidatesUsed).toBe(true);
    expect(hasDigit(getDisplayedCandidates(on)[emptyIdx], solDigit)).toBe(true);

    // Eliminate a candidate in Notes mode while Auto is ON, then undo
    const eliminated = toggleCandidate(on, entry, emptyIdx, solDigit);
    expect(hasDigit(getDisplayedCandidates(eliminated)[emptyIdx], solDigit)).toBe(false);
    const restored = undoMove(eliminated);
    expect(hasDigit(getDisplayedCandidates(restored)[emptyIdx], solDigit)).toBe(true);

    // Place a digit: peer cells automatically lose it; erasing restores it
    const rowPeer = Math.floor(emptyIdx / 9) * 9 + ((emptyIdx % 9) === 0 ? 1 : 0);
    const placed = placeDigit(restored, entry, emptyIdx, solDigit, DEFAULT_SETTINGS).progress;
    expect(hasDigit(getDisplayedCandidates(placed)[rowPeer], solDigit)).toBe(false);
    const erased = eraseCell(placed, entry, emptyIdx);
    expect(hasDigit(getDisplayedCandidates(erased)[emptyIdx], solDigit)).toBe(true);

    // Toggle OFF: hides auto-candidates and shows manual candidates (still empty)
    const off = toggleAutoCandidatesMode(erased);
    expect(off.autoCandidatesEnabled).toBe(false);
    expect(getDisplayedCandidates(off)[emptyIdx]).toBe(0);
  });

  it('counts cloud-synced in-progress puzzles in computeStats even with empty history and 0s timer', () => {
    const entry = makeEntry(puzzles[0]);
    const syncedWithDigit = createInitialProgress(entry);
    const emptyIdx = syncedWithDigit.values.findIndex((v) => v === 0);
    syncedWithDigit.values[emptyIdx] = Number(entry.solution[emptyIdx]);
    syncedWithDigit.history = [];
    syncedWithDigit.elapsedSeconds = 0;

    const entry2 = makeEntry(puzzles[1]);
    const syncedWithAuto = toggleAutoCandidatesMode(createInitialProgress(entry2));
    syncedWithAuto.history = [];
    syncedWithAuto.elapsedSeconds = 0;

    const map = new Map<string, PuzzleEntry>([
      [entry.date, entry],
      [entry2.date, entry2],
    ]);

    const stats = computeStats(
      {
        [entry.date]: syncedWithDigit,
        [entry2.date]: syncedWithAuto,
      },
      puzzles.length,
      new Date('2026-12-30T12:00:00'),
      map
    );

    expect(stats.totalInProgress).toBe(2);
  });
});

