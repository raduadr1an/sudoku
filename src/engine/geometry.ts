import type { Digit } from './types';

export const DIGITS: readonly Digit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const ALL_CANDIDATES_MASK = 0x1ff; // 9 bits: 111111111

export interface Unit {
  kind: 'row' | 'col' | 'box';
  index: number; // 0..8
  name: string;
  cells: readonly number[];
}

export const cellRow = (i: number): number => Math.floor(i / 9);
export const cellCol = (i: number): number => i % 9;
export const cellBox = (i: number): number => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);
export const cellIndex = (r: number, c: number): number => r * 9 + c;
export const cellLabel = (i: number): string => `R${cellRow(i) + 1}C${cellCol(i) + 1}`;

export const ROWS: readonly (readonly number[])[] = Array.from({ length: 9 }, (_, r) =>
  Array.from({ length: 9 }, (_, c) => r * 9 + c)
);

export const COLS: readonly (readonly number[])[] = Array.from({ length: 9 }, (_, c) =>
  Array.from({ length: 9 }, (_, r) => r * 9 + c)
);

export const BOXES: readonly (readonly number[])[] = Array.from({ length: 9 }, (_, b) => {
  const startRow = Math.floor(b / 3) * 3;
  const startCol = (b % 3) * 3;
  const cells: number[] = [];
  for (let dr = 0; dr < 3; dr++) {
    for (let dc = 0; dc < 3; dc++) {
      cells.push((startRow + dr) * 9 + (startCol + dc));
    }
  }
  return cells;
});

export const ALL_UNITS: readonly Unit[] = [
  ...ROWS.map((cells, index) => ({ kind: 'row' as const, index, name: `Row ${index + 1}`, cells })),
  ...COLS.map((cells, index) => ({
    kind: 'col' as const,
    index,
    name: `Column ${index + 1}`,
    cells,
  })),
  ...BOXES.map((cells, index) => ({ kind: 'box' as const, index, name: `Box ${index + 1}`, cells })),
];

export const PEERS: readonly (readonly number[])[] = Array.from({ length: 81 }, (_, i) => {
  const r = cellRow(i);
  const c = cellCol(i);
  const b = cellBox(i);
  const set = new Set<number>();
  for (const idx of ROWS[r]) set.add(idx);
  for (const idx of COLS[c]) set.add(idx);
  for (const idx of BOXES[b]) set.add(idx);
  set.delete(i);
  return Array.from(set).sort((a, bIdx) => a - bIdx);
});

export const digitBit = (d: number): number => 1 << (d - 1);

export const hasDigit = (mask: number, d: number): boolean => (mask & (1 << (d - 1))) !== 0;

export const toggleDigitBit = (mask: number, d: number): number => mask ^ (1 << (d - 1));

export const clearDigitBit = (mask: number, d: number): number => mask & ~(1 << (d - 1));

export const popcount = (mask: number): number => {
  let m = mask & ALL_CANDIDATES_MASK;
  let count = 0;
  while (m !== 0) {
    m &= m - 1;
    count++;
  }
  return count;
};

export const maskToDigits = (mask: number): Digit[] => {
  const out: Digit[] = [];
  for (let d = 1; d <= 9; d++) {
    if ((mask & (1 << (d - 1))) !== 0) {
      out.push(d as Digit);
    }
  }
  return out;
};

export const digitsToMask = (digits: readonly number[]): number => {
  let mask = 0;
  for (const d of digits) {
    if (d >= 1 && d <= 9) mask |= 1 << (d - 1);
  }
  return mask;
};

export const formatCellList = (cells: readonly number[]): string =>
  cells.map(cellLabel).join(', ');

