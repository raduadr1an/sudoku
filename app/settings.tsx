import { useRouter } from 'expo-router';
import {
  Cloud,
  LogIn,
  LogOut,
  RefreshCw,
  Trash2,
  User,
  X,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { MistakeMode } from '../src/engine/types';
import { useApp } from '../src/store/AppContext';
import { FONTS } from '../src/theme/tokens';
import { useTheme } from '../src/theme/ThemeContext';

const MISTAKE_OPTIONS: { value: MistakeMode; title: string; desc: string }[] = [
  {
    value: 'conflicts',
    title: 'Conflicts Only',
    desc: 'Highlights duplicate digits in the same row, column, or box.',
  },
  {
    value: 'solution',
    title: 'Instant Solution Check',
    desc: 'Flags any digit that disagrees with the unique NYT solution immediately.',
  },
  {
    value: 'none',
    title: 'Pure (Off)',
    desc: 'No automatic error highlights while you solve.',
  },
];

function ToggleSwitch({
  value,
  onValueChange,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      hitSlop={6}
      style={[
        styles.switchTrack,
        {
          backgroundColor: value ? colors.accentGold : colors.cellGiven,
          alignItems: value ? 'flex-end' : 'flex-start',
        },
      ]}
    >
      <View style={styles.switchThumb} />
    </Pressable>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const {
    settings,
    updateSettings,
    syncStatus,
    triggerSync,
    clearAllProgress,
    puzzles,
    user,
    displayName,
    cloudSyncStatus,
    syncCloudNow,
    changeDisplayName,
    signOut,
  } = useApp();

  const [nameDraft, setNameDraft] = useState(displayName ?? '');
  const [nameSaving, setNameSaving] = useState(false);
  const [nameMsg, setNameMsg] = useState<string | null>(null);

  useEffect(() => {
    setNameDraft(displayName ?? '');
  }, [displayName]);

  const handleSaveName = async () => {
    setNameMsg(null);
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameMsg('Display name cannot be empty.');
      return;
    }
    setNameSaving(true);
    try {
      const res = await changeDisplayName(trimmed);
      setNameMsg(res.error ?? 'Saved');
    } finally {
      setNameSaving(false);
    }
  };

  const handleSignOut = () => {
    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm(
          'Sign out? Your account progress stays synced to your account and will return when you sign back in.'
        )
      ) {
        void signOut();
      }
      return;
    }
    Alert.alert(
      'Sign Out',
      'Your account progress stays synced to your account and will return when you sign back in.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: () => void signOut() },
      ]
    );
  };

  const handleResetAll = () => {
    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm(
          'This deletes all saved games, streaks, and solve times. The downloaded puzzle archive will stay intact.'
        )
      ) {
        clearAllProgress();
      }
      return;
    }
    Alert.alert(
      'Reset All Progress',
      'This deletes all saved games, streaks, and solve times. The downloaded puzzle archive will stay intact.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset Everything', style: 'destructive', onPress: clearAllProgress },
      ]
    );
  };

  const cloudLabel =
    cloudSyncStatus === 'syncing'
      ? 'Syncing…'
      : cloudSyncStatus === 'synced'
        ? 'Synced'
        : cloudSyncStatus === 'offline'
          ? 'Offline'
          : 'Ready';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.ink }]}>Settings</Text>
        <Pressable
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
          hitSlop={10}
          style={({ pressed }) => [
            styles.closeBtn,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.border,
              opacity: pressed ? 0.6 : 1,
            },
          ]}
        >
          <View pointerEvents="none">
            <X size={18} color={colors.ink} />
          </View>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Account & Cloud Sync */}
        <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>
          ACCOUNT & CLOUD SYNC
        </Text>
        <View
          style={[
            styles.cardGroup,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {!user ? (
            <View style={styles.accountGuestBox}>
              <View style={styles.accountRow}>
                <User size={18} color={colors.inkSecondary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.ink }]}>
                    Offline Guest Mode
                  </Text>
                  <Text style={[styles.rowDesc, { color: colors.inkSecondary }]}>
                    Progress is saved only on this device. Sign in to sync across devices
                    and join the Daily Leaderboard.
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => router.push('/auth')}
                style={[styles.signInBtn, { backgroundColor: colors.accent }]}
              >
                <LogIn size={15} color={colors.accentContrast} />
                <Text style={[styles.signInText, { color: colors.accentContrast }]}>
                  Sign In / Create Account
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.accountProfileBox}>
                <View style={styles.accountRow}>
                  <Cloud size={18} color={colors.accentGold} strokeWidth={2} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: colors.ink }]}>
                      {user.email}
                    </Text>
                    <Text style={[styles.rowDesc, { color: colors.inkSecondary }]}>
                      Cloud sync: {cloudLabel}
                    </Text>
                  </View>
                </View>

                <View style={styles.nameEditRow}>
                  <TextInput
                    value={nameDraft}
                    onChangeText={setNameDraft}
                    placeholder="Display name"
                    placeholderTextColor={colors.inkMuted}
                    maxLength={32}
                    autoCapitalize="words"
                    style={[
                      styles.nameInput,
                      {
                        color: colors.ink,
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}
                  />
                  <Pressable
                    disabled={nameSaving}
                    onPress={() => void handleSaveName()}
                    style={[styles.saveNameBtn, { backgroundColor: colors.accent }]}
                  >
                    {nameSaving ? (
                      <ActivityIndicator size="small" color={colors.accentContrast} />
                    ) : (
                      <Text
                        style={[styles.saveNameText, { color: colors.accentContrast }]}
                      >
                        Save
                      </Text>
                    )}
                  </Pressable>
                </View>
                {nameMsg ? (
                  <Text
                    style={[
                      styles.nameFeedback,
                      {
                        color: nameMsg === 'Saved' ? colors.success : colors.errorInk,
                      },
                    ]}
                  >
                    {nameMsg}
                  </Text>
                ) : null}
              </View>

              <Pressable
                disabled={cloudSyncStatus === 'syncing'}
                onPress={() => void syncCloudNow()}
                style={[
                  styles.actionRow,
                  { borderTopWidth: 1, borderTopColor: colors.border },
                ]}
              >
                {cloudSyncStatus === 'syncing' ? (
                  <ActivityIndicator size="small" color={colors.ink} />
                ) : (
                  <RefreshCw size={16} color={colors.ink} />
                )}
                <Text style={[styles.rowTitle, { color: colors.ink }]}>
                  Sync Cloud Now
                </Text>
              </Pressable>

              <Pressable
                onPress={handleSignOut}
                style={[
                  styles.actionRow,
                  { borderTopWidth: 1, borderTopColor: colors.border },
                ]}
              >
                <LogOut size={16} color={colors.inkSecondary} />
                <Text style={[styles.rowTitle, { color: colors.inkSecondary }]}>
                  Sign Out
                </Text>
              </Pressable>
            </>
          )}
        </View>

        {/* Mistake Checking */}
        <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>
          MISTAKE CHECKING
        </Text>
        <View
          style={[
            styles.cardGroup,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {MISTAKE_OPTIONS.map((opt, idx) => {
            const active = settings.mistakeMode === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => updateSettings({ mistakeMode: opt.value })}
                style={[
                  styles.optionRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.rowTitle, { color: colors.ink }]}>
                    {opt.title}
                  </Text>
                  <Text style={[styles.rowDesc, { color: colors.inkSecondary }]}>
                    {opt.desc}
                  </Text>
                </View>
                <View
                  style={[
                    styles.radio,
                    {
                      borderColor: active ? colors.accentGold : colors.border,
                      backgroundColor: active ? colors.accentGold : 'transparent',
                    },
                  ]}
                >
                  {active && (
                    <View
                      style={[
                        styles.radioDot,
                        { backgroundColor: '#FFFFFF' },
                      ]}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Gameplay Toggles */}
        <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>GAMEPLAY</Text>
        <View
          style={[
            styles.cardGroup,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {[
            {
              key: 'autoRemoveCandidates' as const,
              title: 'Auto-remove pencil marks',
              desc: 'Clears placed digits from peer cells automatically.',
            },
            {
              key: 'highlightMatchingDigits' as const,
              title: 'Highlight matching digits',
              desc: 'Highlights cells with the same digit.',
            },
            {
              key: 'showRemainingCounts' as const,
              title: 'Show remaining digit counts',
              desc: 'Displays how many of each digit remain on the keypad.',
            },
            {
              key: 'showTimer' as const,
              title: 'Show timer',
              desc: 'Shows elapsed time in the game header.',
            },
            {
              key: 'hapticsEnabled' as const,
              title: 'Haptic feedback',
              desc: 'Subtle tactile feedback on taps and solves (iOS/Android).',
            },
          ].map((item, idx) => (
            <View
              key={item.key}
              style={[
                styles.toggleRow,
                idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
              ]}
            >
              <View style={{ flex: 1, gap: 2, paddingRight: 10 }}>
                <Text style={[styles.rowTitle, { color: colors.ink }]}>
                  {item.title}
                </Text>
                <Text style={[styles.rowDesc, { color: colors.inkSecondary }]}>
                  {item.desc}
                </Text>
              </View>
              <ToggleSwitch
                value={settings[item.key]}
                onValueChange={(val) => updateSettings({ [item.key]: val })}
              />
            </View>
          ))}
        </View>

        {/* Data & Sync */}
        <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>DATA & SYNC</Text>
        <View
          style={[
            styles.cardGroup,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => void triggerSync()}
            disabled={syncStatus === 'syncing'}
            style={styles.actionRow}
          >
            {syncStatus === 'syncing' ? (
              <ActivityIndicator size="small" color={colors.ink} />
            ) : (
              <RefreshCw size={17} color={colors.ink} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.ink }]}>
                Sync Today&apos;s NYT Puzzle
              </Text>
              <Text style={[styles.rowDesc, { color: colors.inkSecondary }]}>
                {puzzles.length.toLocaleString()} puzzles stored locally ·{' '}
                {syncStatus === 'updated'
                  ? 'New puzzle added'
                  : syncStatus === 'up_to_date'
                    ? 'Already up to date'
                    : syncStatus === 'offline'
                      ? 'Offline (using bundled archive)'
                      : syncStatus === 'syncing'
                        ? 'Checking NYT…'
                        : 'Tap to check for latest'}
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={handleResetAll}
            style={[
              styles.actionRow,
              { borderTopWidth: 1, borderTopColor: colors.border },
            ]}
          >
            <Trash2 size={17} color={colors.errorInk} />
            <Text style={[styles.rowTitle, { color: colors.errorInk }]}>
              Reset All Progress
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 26,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 36,
    gap: 10,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  sectionLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1.2,
    marginTop: 8,
    marginLeft: 2,
  },
  cardGroup: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accountGuestBox: {
    padding: 14,
    gap: 12,
  },
  accountProfileBox: {
    padding: 14,
    gap: 10,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  signInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
  },
  signInText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
  },
  nameEditRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  nameInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
  },
  saveNameBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9,
    minWidth: 64,
    alignItems: 'center',
  },
  saveNameText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
  },
  nameFeedback: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  rowTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
  },
  rowDesc: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    lineHeight: 16,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  switchTrack: {
    width: 46,
    height: 26,
    borderRadius: 13,
    padding: 3,
    justifyContent: 'center',
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 1.5,
    elevation: 2,
  },
});
