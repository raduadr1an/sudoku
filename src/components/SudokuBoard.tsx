import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cellBox, cellCol, cellRow, hasDigit } from '../engine/geometry';
import type { Digit, HintResult } from '../engine/types';
import { FONTS } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';

interface SudokuBoardProps {
  boardSize: number;
  puzzle: string;
  values: readonly number[];
  candidates: readonly number[];
  selectedCell: number | null;
  errorCells: Set<number>;
  highlightMatchingDigits: boolean;
  hint: HintResult | null;
  hintStep: 1 | 2;
  onSelectCell: (index: number) => void;
}

const DIGITS_3X3: readonly Digit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export function SudokuBoard({
  boardSize,
  puzzle,
  values,
  candidates,
  selectedCell,
  errorCells,
  highlightMatchingDigits,
  hint,
  hintStep,
  onSelectCell,
}: SudokuBoardProps) {
  const { colors } = useTheme();
  const cellSize = boardSize / 9;
  const digitFontSize = Math.round(cellSize * 0.56);
  const noteFontSize = Math.max(8, Math.round(cellSize * 0.23));

  const selectedValue = selectedCell !== null ? values[selectedCell] : 0;
  const selectedRow = selectedCell !== null ? cellRow(selectedCell) : -1;
  const selectedCol = selectedCell !== null ? cellCol(selectedCell) : -1;
  const selectedBox = selectedCell !== null ? cellBox(selectedCell) : -1;

  const hintSets = useMemo(() => {
    const focus = new Set<number>();
    const cause = new Set<number>();
    const target = new Set<number>();
    const elimMap = new Map<number, Set<number>>();

    if (hint) {
      for (const c of hint.focusUnitCells) focus.add(c);
      if (hintStep >= 2) {
        for (const c of hint.causeCells) cause.add(c);
        for (const c of hint.targetCells) target.add(c);
        if (hint.eliminations) {
          for (const e of hint.eliminations) {
            elimMap.set(e.cell, new Set(e.digits));
          }
        }
      } else if (hint.category === 'mistake') {
        for (const c of hint.targetCells) target.add(c);
      }
    }

    return { focus, cause, target, elimMap };
  }, [hint, hintStep]);

  const rows = useMemo(() => [0, 1, 2, 3, 4, 5, 6, 7, 8], []);
  const cols = useMemo(() => [0, 1, 2, 3, 4, 5, 6, 7, 8], []);

  return (
    <View
      style={[
        styles.boardFrame,
        {
          width: boardSize + 6,
          height: boardSize + 6,
          borderColor: colors.boardOuterBorder,
          backgroundColor: colors.surface,
        },
      ]}
    >
      {rows.map((r) => (
        <View key={r} style={styles.row}>
          {cols.map((c) => {
            const idx = r * 9 + c;
            const val = values[idx];
            const isGiven = puzzle[idx] >= '1' && puzzle[idx] <= '9';
            const isSelected = idx === selectedCell;
            const isPeer =
              selectedCell !== null &&
              !isSelected &&
              (r === selectedRow || c === selectedCol || cellBox(idx) === selectedBox);
            const isSameDigit =
              highlightMatchingDigits &&
              selectedValue !== 0 &&
              val === selectedValue &&
              !isSelected;
            const isError = errorCells.has(idx);

            const isHintTarget = hintSets.target.has(idx);
            const isHintCause = hintSets.cause.has(idx);
            const isHintFocus = hintSets.focus.has(idx);
            const elimDigits = hintSets.elimMap.get(idx);

            let bg = isGiven ? colors.cellGiven : colors.surface;
            if (isHintFocus) bg = isGiven ? colors.cellPeerGiven : colors.hintFocusBg;
            if (isPeer) bg = isGiven ? colors.cellPeerGiven : colors.cellPeer;
            if (isSameDigit) bg = colors.cellSameDigit;
            if (isHintCause) bg = colors.hintCauseBg;
            if (isHintTarget) bg = colors.hintTargetBg;
            if (isError) bg = colors.cellErrorBg;
            if (isSelected) bg = colors.cellSelected;

            const borderRightWidth = c === 8 ? 0 : c === 2 || c === 5 ? 2.5 : 1;
            const borderBottomWidth = r === 8 ? 0 : r === 2 || r === 5 ? 2.5 : 1;
            const borderRightColor = c === 2 || c === 5 ? colors.gridBold : colors.gridThin;
            const borderBottomColor = r === 2 || r === 5 ? colors.gridBold : colors.gridThin;

            const mask = candidates[idx];
            const showElimOverlay =
              hint &&
              hintStep >= 2 &&
              hint.category === 'elimination' &&
              elimDigits &&
              elimDigits.size > 0;

            return (
              <Pressable
                key={idx}
                onPress={() => onSelectCell(idx)}
                accessibilityRole="button"
                accessibilityLabel={`Row ${r + 1} Column ${c + 1}${val ? `, ${val}` : ', empty'}`}
                style={[
                  styles.cell,
                  {
                    width: cellSize,
                    height: cellSize,
                    backgroundColor: bg,
                    borderRightWidth,
                    borderBottomWidth,
                    borderRightColor,
                    borderBottomColor,
                  },
                ]}
              >
                {isHintTarget && (
                  <View
                    pointerEvents="none"
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        borderWidth: 2,
                        borderColor:
                          hint?.category === 'mistake' ? colors.errorInk : colors.hintTargetBorder,
                      },
                    ]}
                  />
                )}

                {val !== 0 ? (
                  <Text
                    style={[
                      styles.digitText,
                      {
                        fontSize: digitFontSize,
                        color: isError
                          ? colors.errorInk
                          : isGiven
                            ? colors.givenDigit
                            : colors.playerDigit,
                        fontFamily: isGiven ? FONTS.sansBold : FONTS.sansSemiBold,
                      },
                    ]}
                  >
                    {val}
                  </Text>
                ) : mask !== 0 || showElimOverlay ? (
                  <View style={styles.notesGrid}>
                    {DIGITS_3X3.map((d) => {
                      const hasNote = hasDigit(mask, d);
                      const isElim = elimDigits?.has(d) ?? false;

                      if (!hasNote && !isElim) {
                        return <View key={d} style={styles.noteSlot} />;
                      }

                      return (
                        <View key={d} style={styles.noteSlot}>
                          <Text
                            style={[
                              styles.noteText,
                              {
                                fontSize: noteFontSize,
                                lineHeight: noteFontSize + 1,
                                color: isElim ? colors.hintElimInk : colors.candidateText,
                                fontFamily: isElim ? FONTS.sansBold : FONTS.sansRegular,
                                textDecorationLine: isElim ? 'line-through' : 'none',
                              },
                            ]}
                          >
                            {d}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  boardFrame: {
    borderWidth: 3,
    borderRadius: 0,
    overflow: 'hidden',
    alignSelf: 'center',
  },
  row: {
    flexDirection: 'row',
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitText: {
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
    textAlign: 'center',
  },
  notesGrid: {
    width: '100%',
    height: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 1,
  },
  noteSlot: {
    width: '33.333%',
    height: '33.333%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteText: {
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
    textAlign: 'center',
  },
});

