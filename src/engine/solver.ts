import { ALL_CANDIDATES_MASK, cellBox, cellCol, cellRow, popcount } from './geometry';

export interface SolveResult {
  valid: boolean;
  unique: boolean;
  solution: string | null;
}

const BIT_TO_DIGIT = new Int8Array(513);
for (let d = 0; d < 9; d++) {
  BIT_TO_DIGIT[1 << d] = d + 1;
}

export function solvePuzzle(puzzle81: string): SolveResult {
  if (puzzle81.length !== 81) {
    return { valid: false, unique: false, solution: null };
  }

  const grid = new Int8Array(81);
  const rowMask = new Int32Array(9);
  const colMask = new Int32Array(9);
  const boxMask = new Int32Array(9);
  const empties: number[] = [];

  for (let i = 0; i < 81; i++) {
    const ch = puzzle81[i];
    if (ch === '.' || ch === '0') {
      empties.push(i);
      continue;
    }
    const code = ch.charCodeAt(0) - 48; // '1'..'9' -> 1..9
    if (code < 1 || code > 9) {
      return { valid: false, unique: false, solution: null };
    }
    const bit = 1 << (code - 1);
    const r = cellRow(i);
    const c = cellCol(i);
    const b = cellBox(i);
    if ((rowMask[r] & bit) !== 0 || (colMask[c] & bit) !== 0 || (boxMask[b] & bit) !== 0) {
      return { valid: false, unique: false, solution: null };
    }
    grid[i] = code;
    rowMask[r] |= bit;
    colMask[c] |= bit;
    boxMask[b] |= bit;
  }

  let solutions = 0;
  let firstSolution: string | null = null;

  function backtrack(): void {
    if (solutions >= 2) return;

    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let p = 0; p < empties.length; p++) {
      const idx = empties[p];
      if (grid[idx] !== 0) continue;
      const used = rowMask[cellRow(idx)] | colMask[cellCol(idx)] | boxMask[cellBox(idx)];
      const avail = ALL_CANDIDATES_MASK & ~used;
      if (avail === 0) return;
      const cnt = popcount(avail);
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = idx;
        bestMask = avail;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) {
      solutions++;
      if (firstSolution === null) {
        let s = '';
        for (let i = 0; i < 81; i++) s += grid[i];
        firstSolution = s;
      }
      return;
    }

    const r = cellRow(bestIdx);
    const c = cellCol(bestIdx);
    const b = cellBox(bestIdx);
    let mask = bestMask;
    while (mask !== 0) {
      const bit = mask & -mask;
      mask ^= bit;
      const digit = BIT_TO_DIGIT[bit];
      grid[bestIdx] = digit;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;

      backtrack();

      grid[bestIdx] = 0;
      rowMask[r] ^= bit;
      colMask[c] ^= bit;
      boxMask[b] ^= bit;

      if (solutions >= 2) return;
    }
  }

  backtrack();

  return {
    valid: solutions >= 1,
    unique: solutions === 1,
    solution: firstSolution,
  };
}

