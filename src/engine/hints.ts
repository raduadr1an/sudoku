import { computeAutoCandidates, getConflictingCells, getIncorrectCells } from './candidates';
import {
  ALL_UNITS,
  BOXES,
  COLS,
  DIGITS,
  PEERS,
  ROWS,
  cellBox,
  cellCol,
  cellLabel,
  cellRow,
  digitBit,
  formatCellList,
  hasDigit,
  maskToDigits,
  popcount,
} from './geometry';
import type { CandidateElimination, Digit, HintResult } from './types';

function mergeEliminations(
  items: { cell: number; digit: Digit }[]
): CandidateElimination[] {
  const byCell = new Map<number, Set<Digit>>();
  for (const item of items) {
    let set = byCell.get(item.cell);
    if (!set) {
      set = new Set<Digit>();
      byCell.set(item.cell, set);
    }
    set.add(item.digit);
  }
  return Array.from(byCell.entries())
    .sort(([a], [b]) => a - b)
    .map(([cell, set]) => ({
      cell,
      digits: Array.from(set).sort((a, b) => a - b),
    }));
}

function unitDisplay(unitKind: 'row' | 'col' | 'box', index: number): string {
  if (unitKind === 'row') return `Row ${index + 1}`;
  if (unitKind === 'col') return `Column ${index + 1}`;
  return `Box ${index + 1}`;
}

function combinations<T>(items: readonly T[], k: number): T[][] {
  const result: T[][] = [];
  const chosen: T[] = [];
  function go(start: number): void {
    if (chosen.length === k) {
      result.push(chosen.slice());
      return;
    }
    for (let i = start; i <= items.length - (k - chosen.length); i++) {
      chosen.push(items[i]);
      go(i + 1);
      chosen.pop();
    }
  }
  go(0);
  return result;
}

/**
 * Finds the next human-logical hint for the given board state.
 * Returns null if the board is already completely solved.
 */
export function findNextHint(
  values: readonly number[],
  userCandidates: readonly number[],
  solution: string
): HintResult | null {
  // Check if solved
  let hasEmpty = false;
  for (let i = 0; i < 81; i++) {
    if (values[i] === 0) {
      hasEmpty = true;
      break;
    }
  }

  // Step 0: Mistake guard
  const wrongCells = Array.from(getIncorrectCells(values, solution));
  if (wrongCells.length > 0) {
    const conflicts = getConflictingCells(values);
    const focus = wrongCells[0];
    const hasConflict = conflicts.has(focus);
    return {
      technique: 'Mistake Detected',
      category: 'mistake',
      nudgeText:
        wrongCells.length === 1
          ? `One placed digit doesn't belong in the solution. Review your recent entries.`
          : `${wrongCells.length} placed digits conflict with the unique solution. Clear them before continuing.`,
      explanationText: hasConflict
        ? `${formatCellList(wrongCells)} ${wrongCells.length === 1 ? 'contains a duplicate or incorrect digit' : 'contain conflicting or incorrect digits'}. Erase ${wrongCells.length === 1 ? 'it' : 'them'} so logical deductions stay valid.`
        : `${formatCellList(wrongCells)} ${wrongCells.length === 1 ? 'is not the correct digit' : 'are not the correct digits'} for this puzzle's unique solution. Remove ${wrongCells.length === 1 ? 'it' : 'them'} and continue from a clean state.`,
      focusUnitCells: [],
      causeCells: [],
      targetCells: wrongCells,
    };
  }

  if (!hasEmpty) return null;

  // Build working candidates: honor valid player pencil marks that are a legal subset
  // and still contain the true solution digit.
  const auto = computeAutoCandidates(values);
  const cands = auto.slice();
  const missingTrueCandidateCells: number[] = [];

  for (let i = 0; i < 81; i++) {
    if (values[i] !== 0) continue;
    const uc = userCandidates[i];
    if (uc !== 0) {
      const solDigit = solution.charCodeAt(i) - 48;
      const isLegalSubset = (uc & ~auto[i]) === 0;
      if (isLegalSubset && hasDigit(uc, solDigit)) {
        cands[i] = uc;
      } else if (!hasDigit(uc, solDigit)) {
        missingTrueCandidateCells.push(i);
      }
    }
  }

  // If the player has active pencil marks but accidentally erased a solution candidate,
  // warn them rather than building confusing hints off stale notes.
  if (missingTrueCandidateCells.length > 0) {
    const first = missingTrueCandidateCells[0];
    return {
      technique: 'Candidate Warning',
      category: 'mistake',
      nudgeText: `Your pencil marks in ${cellLabel(first)} are missing a needed candidate.`,
      explanationText: `One or more cells (${formatCellList(missingTrueCandidateCells.slice(0, 4))}) have pencil marks that exclude the correct digit. Try running Auto-Candidates or double-checking your notes.`,
      focusUnitCells: [],
      causeCells: [],
      targetCells: missingTrueCandidateCells.slice(0, 4),
    };
  }

  // 1. Naked Single
  for (let i = 0; i < 81; i++) {
    if (values[i] !== 0) continue;
    if (popcount(cands[i]) === 1) {
      const digit = maskToDigits(cands[i])[0];
      const peersWithEvidence = PEERS[i].filter((p) => values[p] !== 0);
      return {
        technique: 'Naked Single',
        category: 'placement',
        nudgeText: `Look closely at ${cellLabel(i)} — only one candidate can legally fit there.`,
        explanationText: `Every other digit is already eliminated by peers in ${unitDisplay('row', cellRow(i))}, ${unitDisplay('col', cellCol(i))}, or ${unitDisplay('box', cellBox(i))}. Therefore ${cellLabel(i)} must be ${digit}.`,
        focusUnitCells: Array.from(
          new Set([
            ...ROWS[cellRow(i)],
            ...COLS[cellCol(i)],
            ...BOXES[cellBox(i)],
          ])
        ),
        causeCells: peersWithEvidence,
        targetCells: [i],
        placement: { cell: i, digit },
      };
    }
  }

  // 2. Hidden Single
  for (const unit of ALL_UNITS) {
    for (const digit of DIGITS) {
      const bit = digitBit(digit);
      let alreadyPlaced = false;
      const spots: number[] = [];
      for (const cell of unit.cells) {
        if (values[cell] === digit) {
          alreadyPlaced = true;
          break;
        }
        if (values[cell] === 0 && (cands[cell] & bit) !== 0) {
          spots.push(cell);
        }
      }
      if (!alreadyPlaced && spots.length === 1) {
        const target = spots[0];
        const blockingCells = new Set<number>();
        for (const cell of unit.cells) {
          if (cell === target || values[cell] !== 0) continue;
          for (const p of PEERS[cell]) {
            if (values[p] === digit) blockingCells.add(p);
          }
        }
        return {
          technique: 'Hidden Single',
          category: 'placement',
          nudgeText: `Check where ${digit} can go in ${unit.name}.`,
          explanationText: `In ${unit.name}, ${digit} has only one remaining legal cell: ${cellLabel(target)}. Every other empty cell in ${unit.name} sees a ${digit} elsewhere.`,
          focusUnitCells: unit.cells.slice(),
          causeCells: Array.from(blockingCells),
          targetCells: [target],
          placement: { cell: target, digit },
        };
      }
    }
  }

  // 3. Pointing Pair / Pointing Triple
  for (let b = 0; b < 9; b++) {
    const boxCells = BOXES[b];
    for (const digit of DIGITS) {
      const bit = digitBit(digit);
      const spots = boxCells.filter((c) => values[c] === 0 && (cands[c] & bit) !== 0);
      if (spots.length < 2 || spots.length > 3) continue;

      const sameRow = spots.every((c) => cellRow(c) === cellRow(spots[0]));
      if (sameRow) {
        const r = cellRow(spots[0]);
        const elims = ROWS[r]
          .filter((c) => cellBox(c) !== b && values[c] === 0 && (cands[c] & bit) !== 0)
          .map((cell) => ({ cell, digit }));
        if (elims.length > 0) {
          const merged = mergeEliminations(elims);
          const technique = spots.length === 2 ? 'Pointing Pair' : 'Pointing Triple';
          return {
            technique,
            category: 'elimination',
            nudgeText: `Look at where ${digit} can sit inside Box ${b + 1} — notice it lines up along Row ${r + 1}.`,
            explanationText: `In Box ${b + 1}, ${digit} is locked to ${formatCellList(spots)}, all within Row ${r + 1}. Because one of those cells must be ${digit}, you can eliminate ${digit} from ${formatCellList(merged.map((e) => e.cell))} elsewhere in Row ${r + 1}.`,
            focusUnitCells: [...boxCells, ...ROWS[r]],
            causeCells: spots,
            targetCells: merged.map((e) => e.cell),
            eliminations: merged,
          };
        }
      }

      const sameCol = spots.every((c) => cellCol(c) === cellCol(spots[0]));
      if (sameCol) {
        const col = cellCol(spots[0]);
        const elims = COLS[col]
          .filter((c) => cellBox(c) !== b && values[c] === 0 && (cands[c] & bit) !== 0)
          .map((cell) => ({ cell, digit }));
        if (elims.length > 0) {
          const merged = mergeEliminations(elims);
          const technique = spots.length === 2 ? 'Pointing Pair' : 'Pointing Triple';
          return {
            technique,
            category: 'elimination',
            nudgeText: `Look at where ${digit} can sit inside Box ${b + 1} — notice it lines up along Column ${col + 1}.`,
            explanationText: `In Box ${b + 1}, ${digit} is locked to ${formatCellList(spots)}, all within Column ${col + 1}. Because one of those cells must be ${digit}, you can eliminate ${digit} from ${formatCellList(merged.map((e) => e.cell))} elsewhere in Column ${col + 1}.`,
            focusUnitCells: [...boxCells, ...COLS[col]],
            causeCells: spots,
            targetCells: merged.map((e) => e.cell),
            eliminations: merged,
          };
        }
      }
    }
  }

  // 4. Box-Line Reduction (Claiming)
  for (const unit of ALL_UNITS) {
    if (unit.kind === 'box') continue;
    for (const digit of DIGITS) {
      const bit = digitBit(digit);
      const spots = unit.cells.filter((c) => values[c] === 0 && (cands[c] & bit) !== 0);
      if (spots.length < 2 || spots.length > 3) continue;
      const box = cellBox(spots[0]);
      if (!spots.every((c) => cellBox(c) === box)) continue;
      const spotSet = new Set(spots);
      const elims = BOXES[box]
        .filter((c) => !spotSet.has(c) && values[c] === 0 && (cands[c] & bit) !== 0)
        .map((cell) => ({ cell, digit }));
      if (elims.length > 0) {
        const merged = mergeEliminations(elims);
        return {
          technique: 'Box-Line Reduction',
          category: 'elimination',
          nudgeText: `In ${unit.name}, all remaining spots for ${digit} fall inside Box ${box + 1}.`,
          explanationText: `Since ${digit} in ${unit.name} must appear in ${formatCellList(spots)} (all inside Box ${box + 1}), it cannot appear anywhere else in Box ${box + 1}. Eliminate ${digit} from ${formatCellList(merged.map((e) => e.cell))}.`,
          focusUnitCells: [...unit.cells, ...BOXES[box]],
          causeCells: spots,
          targetCells: merged.map((e) => e.cell),
          eliminations: merged,
        };
      }
    }
  }

  // 5. Naked Pair & Naked Triple
  for (const size of [2, 3] as const) {
    for (const unit of ALL_UNITS) {
      const empties = unit.cells.filter((c) => values[c] === 0 && popcount(cands[c]) >= 2 && popcount(cands[c]) <= size);
      if (empties.length < size) continue;
      for (const group of combinations(empties, size)) {
        let union = 0;
        for (const c of group) union |= cands[c];
        if (popcount(union) !== size) continue;
        const groupSet = new Set(group);
        const rawElims: { cell: number; digit: Digit }[] = [];
        for (const c of unit.cells) {
          if (groupSet.has(c) || values[c] !== 0) continue;
          const overlap = cands[c] & union;
          if (overlap !== 0) {
            for (const d of maskToDigits(overlap)) {
              rawElims.push({ cell: c, digit: d });
            }
          }
        }
        if (rawElims.length > 0) {
          const merged = mergeEliminations(rawElims);
          const pairDigits = maskToDigits(union);
          const technique = size === 2 ? 'Naked Pair' : 'Naked Triple';
          return {
            technique,
            category: 'elimination',
            nudgeText: `Check ${unit.name} for a ${technique} sharing {${pairDigits.join(', ')}}.`,
            explanationText: `In ${unit.name}, cells ${formatCellList(group)} can only contain {${pairDigits.join(', ')}}. Those ${size} digits are reserved for those ${size} cells, so remove them from ${formatCellList(merged.map((e) => e.cell))}.`,
            focusUnitCells: unit.cells.slice(),
            causeCells: group,
            targetCells: merged.map((e) => e.cell),
            eliminations: merged,
          };
        }
      }
    }
  }

  // 6. Hidden Pair & Hidden Triple
  for (const size of [2, 3] as const) {
    for (const unit of ALL_UNITS) {
      const candidateDigits: Digit[] = [];
      const digitCells = new Map<Digit, number[]>();
      for (const d of DIGITS) {
        const bit = digitBit(d);
        const spots = unit.cells.filter((c) => values[c] === 0 && (cands[c] & bit) !== 0);
        if (spots.length >= 2 && spots.length <= size) {
          candidateDigits.push(d);
          digitCells.set(d, spots);
        }
      }
      if (candidateDigits.length < size) continue;
      for (const groupDigits of combinations(candidateDigits, size)) {
        const cellSet = new Set<number>();
        let groupMask = 0;
        for (const d of groupDigits) {
          groupMask |= digitBit(d);
          for (const c of digitCells.get(d)!) cellSet.add(c);
        }
        if (cellSet.size !== size) continue;
        const cells = Array.from(cellSet).sort((a, b) => a - b);
        const rawElims: { cell: number; digit: Digit }[] = [];
        for (const c of cells) {
          const extra = cands[c] & ~groupMask;
          if (extra !== 0) {
            for (const d of maskToDigits(extra)) {
              rawElims.push({ cell: c, digit: d });
            }
          }
        }
        if (rawElims.length > 0) {
          const merged = mergeEliminations(rawElims);
          const technique = size === 2 ? 'Hidden Pair' : 'Hidden Triple';
          return {
            technique,
            category: 'elimination',
            nudgeText: `In ${unit.name}, digits {${groupDigits.join(', ')}} are restricted to just ${size} cells.`,
            explanationText: `In ${unit.name}, the digits {${groupDigits.join(', ')}} can only appear in ${formatCellList(cells)}. Every other candidate in those cells can be safely eliminated.`,
            focusUnitCells: unit.cells.slice(),
            causeCells: cells,
            targetCells: merged.map((e) => e.cell),
            eliminations: merged,
          };
        }
      }
    }
  }

  // 7. X-Wing (rows and columns)
  for (const digit of DIGITS) {
    const bit = digitBit(digit);

    // Row-based X-Wing
    const rowCandidates: { row: number; cols: [number, number] }[] = [];
    for (let r = 0; r < 9; r++) {
      const cols: number[] = [];
      for (let c = 0; c < 9; c++) {
        const idx = r * 9 + c;
        if (values[idx] === 0 && (cands[idx] & bit) !== 0) cols.push(c);
      }
      if (cols.length === 2) rowCandidates.push({ row: r, cols: [cols[0], cols[1]] });
    }
    for (let i = 0; i < rowCandidates.length; i++) {
      for (let j = i + 1; j < rowCandidates.length; j++) {
        const a = rowCandidates[i];
        const b = rowCandidates[j];
        if (a.cols[0] !== b.cols[0] || a.cols[1] !== b.cols[1]) continue;
        const [c1, c2] = a.cols;
        const elims: { cell: number; digit: Digit }[] = [];
        for (let r = 0; r < 9; r++) {
          if (r === a.row || r === b.row) continue;
          const idx1 = r * 9 + c1;
          const idx2 = r * 9 + c2;
          if (values[idx1] === 0 && (cands[idx1] & bit) !== 0) elims.push({ cell: idx1, digit });
          if (values[idx2] === 0 && (cands[idx2] & bit) !== 0) elims.push({ cell: idx2, digit });
        }
        if (elims.length > 0) {
          const merged = mergeEliminations(elims);
          const corners = [
            a.row * 9 + c1,
            a.row * 9 + c2,
            b.row * 9 + c1,
            b.row * 9 + c2,
          ];
          return {
            technique: 'X-Wing',
            category: 'elimination',
            nudgeText: `Look for an X-Wing on ${digit} spanning Rows ${a.row + 1} and ${b.row + 1}.`,
            explanationText: `In Rows ${a.row + 1} and ${b.row + 1}, ${digit} can only appear in Columns ${c1 + 1} and ${c2 + 1}. That locks ${digit} into those two columns, eliminating it from ${formatCellList(merged.map((e) => e.cell))}.`,
            focusUnitCells: [...COLS[c1], ...COLS[c2]],
            causeCells: corners,
            targetCells: merged.map((e) => e.cell),
            eliminations: merged,
          };
        }
      }
    }

    // Column-based X-Wing
    const colCandidates: { col: number; rows: [number, number] }[] = [];
    for (let c = 0; c < 9; c++) {
      const rows: number[] = [];
      for (let r = 0; r < 9; r++) {
        const idx = r * 9 + c;
        if (values[idx] === 0 && (cands[idx] & bit) !== 0) rows.push(r);
      }
      if (rows.length === 2) colCandidates.push({ col: c, rows: [rows[0], rows[1]] });
    }
    for (let i = 0; i < colCandidates.length; i++) {
      for (let j = i + 1; j < colCandidates.length; j++) {
        const a = colCandidates[i];
        const b = colCandidates[j];
        if (a.rows[0] !== b.rows[0] || a.rows[1] !== b.rows[1]) continue;
        const [r1, r2] = a.rows;
        const elims: { cell: number; digit: Digit }[] = [];
        for (let c = 0; c < 9; c++) {
          if (c === a.col || c === b.col) continue;
          const idx1 = r1 * 9 + c;
          const idx2 = r2 * 9 + c;
          if (values[idx1] === 0 && (cands[idx1] & bit) !== 0) elims.push({ cell: idx1, digit });
          if (values[idx2] === 0 && (cands[idx2] & bit) !== 0) elims.push({ cell: idx2, digit });
        }
        if (elims.length > 0) {
          const merged = mergeEliminations(elims);
          const corners = [
            r1 * 9 + a.col,
            r2 * 9 + a.col,
            r1 * 9 + b.col,
            r2 * 9 + b.col,
          ];
          return {
            technique: 'X-Wing',
            category: 'elimination',
            nudgeText: `Look for an X-Wing on ${digit} spanning Columns ${a.col + 1} and ${b.col + 1}.`,
            explanationText: `In Columns ${a.col + 1} and ${b.col + 1}, ${digit} can only appear in Rows ${r1 + 1} and ${r2 + 1}. That locks ${digit} into those two rows, eliminating it from ${formatCellList(merged.map((e) => e.cell))}.`,
            focusUnitCells: [...ROWS[r1], ...ROWS[r2]],
            causeCells: corners,
            targetCells: merged.map((e) => e.cell),
            eliminations: merged,
          };
        }
      }
    }
  }

  // 8. Guided Deduction fallback (pick most constrained unsolved cell)
  let bestCell = -1;
  let bestCount = 10;
  for (let i = 0; i < 81; i++) {
    if (values[i] !== 0) continue;
    const cnt = popcount(cands[i]);
    if (cnt < bestCount) {
      bestCount = cnt;
      bestCell = i;
    }
  }
  const solDigit = (solution.charCodeAt(bestCell) - 48) as Digit;
  const remainingDigits = maskToDigits(cands[bestCell]);
  return {
    technique: 'Guided Deduction',
    category: 'placement',
    nudgeText: `This step requires a deeper chain. Focus on ${cellLabel(bestCell)} in Box ${cellBox(bestCell) + 1} (candidates: ${remainingDigits.join(', ')}).`,
    explanationText: `After accounting for deeper forcing chains across ${unitDisplay('row', cellRow(bestCell))}, ${unitDisplay('col', cellCol(bestCell))}, and ${unitDisplay('box', cellBox(bestCell))}, the other candidates in ${cellLabel(bestCell)} lead to a contradiction. ${cellLabel(bestCell)} must be ${solDigit}.`,
    focusUnitCells: BOXES[cellBox(bestCell)].slice(),
    causeCells: [],
    targetCells: [bestCell],
    placement: { cell: bestCell, digit: solDigit },
  };
}

