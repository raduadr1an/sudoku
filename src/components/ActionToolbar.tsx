import { Eraser, Lightbulb, Pencil, Sparkles, Undo2 } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FONTS } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';

interface ActionToolbarProps {
  canUndo: boolean;
  notesMode: boolean;
  autoCandidatesMode: boolean;
  disabled?: boolean;
  onUndo: () => void;
  onErase: () => void;
  onToggleNotes: () => void;
  onAutoCandidates: () => void;
  onHint: () => void;
}

interface ToolButtonProps {
  label: string;
  active?: boolean;
  badge?: string;
  disabled?: boolean;
  onPress: () => void;
  icon: React.ReactNode;
}

function ToolButton({ label, active, badge, disabled, onPress, icon }: ToolButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: active
            ? colors.accent
            : pressed
              ? colors.surfaceSubtle
              : 'transparent',
          opacity: disabled ? 0.35 : 1,
        },
      ]}
    >
      <View style={styles.iconWrap} pointerEvents="none">
        {icon}
        {badge ? (
          <View style={[styles.badge, { backgroundColor: colors.accentGold }]}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <Text
        style={[
          styles.label,
          { color: active ? colors.accentContrast : colors.inkSecondary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ActionToolbar({
  canUndo,
  notesMode,
  autoCandidatesMode,
  disabled,
  onUndo,
  onErase,
  onToggleNotes,
  onAutoCandidates,
  onHint,
}: ActionToolbarProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.row}>
      <ToolButton
        label="Undo"
        disabled={disabled || !canUndo}
        onPress={onUndo}
        icon={<Undo2 size={20} color={colors.ink} strokeWidth={1.8} />}
      />
      <ToolButton
        label="Erase"
        disabled={disabled}
        onPress={onErase}
        icon={<Eraser size={20} color={colors.ink} strokeWidth={1.8} />}
      />
      <ToolButton
        label="Notes"
        active={notesMode}
        badge={notesMode ? 'ON' : undefined}
        disabled={disabled}
        onPress={onToggleNotes}
        icon={
          <Pencil
            size={20}
            color={notesMode ? colors.accentContrast : colors.ink}
            strokeWidth={1.8}
          />
        }
      />
      <ToolButton
        label="Auto"
        active={autoCandidatesMode}
        badge={autoCandidatesMode ? 'ON' : undefined}
        disabled={disabled}
        onPress={onAutoCandidates}
        icon={
          <Sparkles
            size={20}
            color={autoCandidatesMode ? colors.accentContrast : colors.ink}
            strokeWidth={1.8}
          />
        }
      />
      <ToolButton
        label="Hint"
        disabled={disabled}
        onPress={onHint}
        icon={<Lightbulb size={20} color={colors.accentGold} strokeWidth={2} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 448,
    alignSelf: 'center',
    gap: 6,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    gap: 4,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    width: 24,
    height: 24,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -14,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  badgeText: {
    fontFamily: FONTS.sansBold,
    fontSize: 8,
    color: '#121212',
    letterSpacing: 0.3,
  },
  label: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
  },
});

