import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface MiniBoardPreviewProps {
  puzzle: string;
  values?: readonly number[];
  size?: number;
}

export function MiniBoardPreview({ puzzle, values, size = 108 }: MiniBoardPreviewProps) {
  const { colors } = useTheme();
  const inner = size - 2;
  const cellSize = inner / 9;

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderColor: colors.boardOuterBorder,
          backgroundColor: colors.surface,
        },
      ]}
    >
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((r) => (
        <View key={r} style={styles.row}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((c) => {
            const idx = r * 9 + c;
            const isGiven = puzzle[idx] >= '1' && puzzle[idx] <= '9';
            const isFilled = !isGiven && values ? values[idx] !== 0 : false;
            const borderRightWidth = c === 8 ? 0 : c === 2 || c === 5 ? 1.5 : 0.5;
            const borderBottomWidth = r === 8 ? 0 : r === 2 || r === 5 ? 1.5 : 0.5;
            return (
              <View
                key={idx}
                style={{
                  width: cellSize,
                  height: cellSize,
                  borderRightWidth,
                  borderBottomWidth,
                  borderRightColor: c === 2 || c === 5 ? colors.gridBold : colors.gridThin,
                  borderBottomColor: r === 2 || r === 5 ? colors.gridBold : colors.gridThin,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isGiven
                    ? colors.cellGiven
                    : isFilled
                      ? colors.accentGoldSoft
                      : colors.surface,
                }}
              >
                {(isGiven || isFilled) && (
                  <View
                    style={{
                      width: Math.max(3, cellSize * 0.42),
                      height: Math.max(3, cellSize * 0.42),
                      borderRadius: 99,
                      backgroundColor: isGiven ? colors.givenDigit : colors.accentGold,
                      opacity: isGiven ? 0.85 : 0.9,
                    }}
                  />
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderWidth: 1.5,
    borderRadius: 4,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
  },
});

