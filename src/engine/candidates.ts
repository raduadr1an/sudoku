import { ALL_CANDIDATES_MASK, PEERS, clearDigitBit, digitBit } from './geometry';
import type { MistakeMode } from './types';

/**
 * Computes the legal candidate bitmask (bits 0..8 for digits 1..9)
 * for every empty cell based on currently placed digits.
 * Filled cells get mask 0.
 */
export function computeAutoCandidates(values: readonly number[]): number[] {
  const candidates = new Array<number>(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (values[i] !== 0) continue;
    let used = 0;
    const peers = PEERS[i];
    for (let p = 0; p < peers.length; p++) {
      const v = values[peers[p]];
      if (v !== 0) used |= digitBit(v);
    }
    candidates[i] = ALL_CANDIDATES_MASK & ~used;
  }
  return candidates;
}

/**
 * Returns a new candidate array with `digit` removed from all 20 peers
 * of `cell`, and `cell` itself cleared to 0.
 */
export function prunePeerCandidates(
  candidates: readonly number[],
  cell: number,
  digit: number
): number[] {
  const next = candidates.slice();
  next[cell] = 0;
  const peers = PEERS[cell];
  for (let p = 0; p < peers.length; p++) {
    const peer = peers[p];
    next[peer] = clearDigitBit(next[peer], digit);
  }
  return next;
}

/**
 * Returns all cell indices whose non-zero digit conflicts with at least
 * one peer in the same row, column, or 3x3 box.
 */
export function getConflictingCells(values: readonly number[]): Set<number> {
  const conflicts = new Set<number>();
  for (let i = 0; i < 81; i++) {
    const v = values[i];
    if (v === 0) continue;
    const peers = PEERS[i];
    for (let p = 0; p < peers.length; p++) {
      const peer = peers[p];
      if (values[peer] === v) {
        conflicts.add(i);
        conflicts.add(peer);
      }
    }
  }
  return conflicts;
}

/**
 * Returns all filled cell indices that do not match the puzzle's unique solution.
 */
export function getIncorrectCells(values: readonly number[], solution: string): Set<number> {
  const wrong = new Set<number>();
  for (let i = 0; i < 81; i++) {
    const v = values[i];
    if (v !== 0 && v !== solution.charCodeAt(i) - 48) {
      wrong.add(i);
    }
  }
  return wrong;
}

/**
 * Returns the error cells that should be visually highlighted under the chosen mistake mode.
 */
export function getVisibleErrorCells(
  values: readonly number[],
  solution: string,
  mode: MistakeMode
): Set<number> {
  if (mode === 'none') return new Set<number>();
  if (mode === 'conflicts') return getConflictingCells(values);
  return getIncorrectCells(values, solution);
}

