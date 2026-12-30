import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, Pause, Play, Settings } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionToolbar } from '../../src/components/ActionToolbar';
import { HintPanel } from '../../src/components/HintPanel';
import { NumberPad } from '../../src/components/NumberPad';
import { PauseOverlay } from '../../src/components/PauseOverlay';
import { SudokuBoard } from '../../src/components/SudokuBoard';
import { VictoryModal } from '../../src/components/VictoryModal';
import { formatDisplayDate, pickRandomUnsolved } from '../../src/data/puzzles';
import {
  applyHintToBoard,
  createInitialProgress,
  eraseCell,
  formatTime,
  getDisplayedCandidates,
  getRemainingDigitCounts,
  hasAnyProgress,
  placeDigit,
  recordHintRevealed,
  toggleAutoCandidatesMode,
  toggleCandidate,
  undoMove,
} from '../../src/engine/board';
import { getVisibleErrorCells } from '../../src/engine/candidates';
import { findNextHint } from '../../src/engine/hints';
import { computeStats } from '../../src/engine/stats';
import { mergeSingleProgress, progressesMatch } from '../../src/engine/syncMerge';
import type { Digit, GameProgress, HintResult } from '../../src/engine/types';
import { useApp } from '../../src/store/AppContext';
import { FONTS } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeContext';
import {
  triggerErrorHaptic,
  triggerLightHaptic,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
} from '../../src/utils/haptics';

export default function GameScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const {
    hydrated,
    puzzles,
    puzzleByDate,
    progressByDate,
    settings,
    saveProgress,
    clearPuzzleProgress,
    setLastPlayedDate,
  } = useApp();

  const puzzle = useMemo(() => {
    if (!date) return undefined;
    return puzzleByDate.get(date);
  }, [date, puzzleByDate]);

  const [progress, setProgress] = useState<GameProgress | null>(null);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hint, setHint] = useState<HintResult | null>(null);
  const [hintStep, setHintStep] = useState<1 | 2>(1);
  const [showVictory, setShowVictory] = useState(false);
  const [isPersonalBest, setIsPersonalBest] = useState(false);
  const [isFocused, setIsFocused] = useState(true);

  const loadedDateRef = useRef<string | null>(null);
  const progressRef = useRef<GameProgress | null>(null);
  const lastSavedTickRef = useRef<number>(-1);
  const hintCountedRef = useRef(false);
  const puzzleRef = useRef(puzzle);
  progressRef.current = progress;
  puzzleRef.current = puzzle;

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => {
        setIsFocused(false);
      };
    }, [])
  );

  // Initialize progress once hydrated for the active route date, and reconcile incoming cloud syncs
  useEffect(() => {
    if (!hydrated || !puzzle) return;
    const existing = progressByDate[puzzle.date];

    if (loadedDateRef.current !== puzzle.date) {
      loadedDateRef.current = puzzle.date;
      const initial = existing ?? createInitialProgress(puzzle);
      lastSavedTickRef.current = initial.elapsedSeconds;
      hintCountedRef.current = false;
      setProgress(initial);
      setSelectedCell(null);
      setNotesMode(false);
      setPaused(false);
      setHint(null);
      setHintStep(1);
      setShowVictory(false);
      setIsPersonalBest(false);
      setLastPlayedDate(puzzle.date);
      return;
    }

    if (!existing) return;
    const curr = progressRef.current;
    if (!curr || curr.date !== puzzle.date) return;

    const winner = mergeSingleProgress(curr, existing);
    if (winner === existing && !progressesMatch(curr, existing)) {
      lastSavedTickRef.current = existing.elapsedSeconds;
      setProgress(existing);
      setHint(null);
      setHintStep(1);
    }
  }, [hydrated, puzzle, progressByDate, setLastPlayedDate]);

  const commitProgress = useCallback(
    (next: GameProgress) => {
      setProgress(next);
      saveProgress(next);
    },
    [saveProgress]
  );

  // Auto-pause when backgrounded
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        setPaused(true);
      }
    });
    return () => sub.remove();
  }, []);

  // 1-second timer while focused, active, unpaused, and unsolved (pure state updater)
  useEffect(() => {
    if (!progress || paused || !isFocused || progress.completed) return;
    const id = setInterval(() => {
      setProgress((prev) => {
        if (!prev || prev.completed) return prev;
        return { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [paused, isFocused, Boolean(progress?.completed), Boolean(progress)]);

  // Persist timer every 5 seconds outside of state updaters / render passes
  useEffect(() => {
    if (
      !progress ||
      progress.completed ||
      progress.elapsedSeconds <= 0 ||
      progress.elapsedSeconds % 5 !== 0 ||
      lastSavedTickRef.current === progress.elapsedSeconds
    ) {
      return;
    }
    lastSavedTickRef.current = progress.elapsedSeconds;
    saveProgress({ ...progress, updatedAt: new Date().toISOString() });
  }, [progress, saveProgress]);

  // Flush latest progress when leaving GameScreen (e.g. Android hardware back)
  useEffect(() => {
    return () => {
      const curr = progressRef.current;
      const puz = puzzleRef.current;
      if (curr && puz && hasAnyProgress(curr, puz)) {
        saveProgress({ ...curr, updatedAt: new Date().toISOString() });
      }
    };
  }, [saveProgress]);

  const handleSelectCell = useCallback(
    (idx: number) => {
      setSelectedCell(idx);
      triggerSelectionHaptic(settings.hapticsEnabled);
    },
    [settings.hapticsEnabled]
  );

  const handleDigitInput = useCallback(
    (digit: Digit) => {
      const curr = progressRef.current;
      if (!curr || !puzzle || selectedCell === null || paused || curr.completed) return;

      if (notesMode) {
        const next = toggleCandidate(curr, puzzle, selectedCell, digit);
        if (next !== curr) {
          commitProgress(next);
          triggerSelectionHaptic(settings.hapticsEnabled);
        }
        return;
      }

      const prevBest = computeStats(progressByDate, puzzles.length).bestTimeSeconds;
      const res = placeDigit(curr, puzzle, selectedCell, digit, settings);
      if (res.progress !== curr) {
        setHint(null);
        commitProgress(res.progress);
        if (res.justCompleted) {
          const beatBest = prevBest === null || res.progress.elapsedSeconds <= prevBest;
          setIsPersonalBest(beatBest);
          setShowVictory(true);
          triggerSuccessHaptic(settings.hapticsEnabled);
        } else if (res.wasMistake && settings.mistakeMode === 'solution') {
          triggerErrorHaptic(settings.hapticsEnabled);
        } else {
          triggerLightHaptic(settings.hapticsEnabled);
        }
      }
    },
    [puzzle, selectedCell, paused, notesMode, settings, commitProgress, progressByDate, puzzles.length]
  );

  const handleUndo = useCallback(() => {
    const curr = progressRef.current;
    if (!curr || paused || curr.completed) return;
    const next = undoMove(curr);
    if (next !== curr) {
      setHint(null);
      commitProgress(next);
      triggerSelectionHaptic(settings.hapticsEnabled);
    }
  }, [paused, commitProgress, settings.hapticsEnabled]);

  const handleErase = useCallback(() => {
    const curr = progressRef.current;
    if (!curr || !puzzle || selectedCell === null || paused || curr.completed) return;
    const next = eraseCell(curr, puzzle, selectedCell);
    if (next !== curr) {
      setHint(null);
      commitProgress(next);
      triggerSelectionHaptic(settings.hapticsEnabled);
    }
  }, [puzzle, selectedCell, paused, commitProgress, settings.hapticsEnabled]);

  const handleAutoCandidates = useCallback(() => {
    const curr = progressRef.current;
    if (!curr || paused || curr.completed) return;
    const next = toggleAutoCandidatesMode(curr);
    setHint(null);
    commitProgress(next);
    triggerLightHaptic(settings.hapticsEnabled);
  }, [paused, commitProgress, settings.hapticsEnabled]);

  const handleRequestHint = useCallback(() => {
    const curr = progressRef.current;
    if (!curr || !puzzle || paused || curr.completed) return;
    const found = findNextHint(
      curr.values,
      getDisplayedCandidates(curr),
      puzzle.solution
    );
    if (found) {
      hintCountedRef.current = false;
      setHint(found);
      setHintStep(1);
      if (found.targetCells.length > 0) {
        setSelectedCell(found.targetCells[0]);
      }
      triggerLightHaptic(settings.hapticsEnabled);
    }
  }, [puzzle, paused, settings.hapticsEnabled]);

  const handleExplainHint = useCallback(() => {
    const curr = progressRef.current;
    if (!curr || !hint) return;
    if (hint.category !== 'mistake' && !hintCountedRef.current) {
      hintCountedRef.current = true;
      commitProgress(recordHintRevealed(curr));
    }
    setHintStep(2);
  }, [hint, commitProgress]);

  const handleApplyHint = useCallback(() => {
    const curr = progressRef.current;
    if (!curr || !puzzle || !hint) return;
    const prevBest = computeStats(progressByDate, puzzles.length).bestTimeSeconds;
    const res = applyHintToBoard(curr, puzzle, hint, settings, hintCountedRef.current);
    hintCountedRef.current = false;
    commitProgress(res.progress);
    setHint(null);
    setHintStep(1);
    if (res.justCompleted) {
      const beatBest = prevBest === null || res.progress.elapsedSeconds <= prevBest;
      setIsPersonalBest(beatBest);
      setShowVictory(true);
      triggerSuccessHaptic(settings.hapticsEnabled);
    } else {
      triggerLightHaptic(settings.hapticsEnabled);
    }
  }, [puzzle, hint, settings, commitProgress, progressByDate, puzzles.length]);

  const handleRestart = useCallback(() => {
    if (!puzzle) return;
    const doReset = () => {
      clearPuzzleProgress(puzzle.date);
      const fresh = createInitialProgress(puzzle);
      lastSavedTickRef.current = 0;
      hintCountedRef.current = false;
      setProgress(fresh);
      setHint(null);
      setHintStep(1);
      setPaused(false);
      setSelectedCell(null);
      setNotesMode(false);
    };
    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm('Clear all digits, notes, and timer progress for this puzzle?')
      ) {
        doReset();
      }
      return;
    }
    Alert.alert(
      'Restart Puzzle',
      'Clear all digits, notes, and timer progress for this puzzle?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restart', style: 'destructive', onPress: doReset },
      ]
    );
  }, [puzzle, clearPuzzleProgress]);

  // Web keyboard shortcuts
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isFocused || paused || showVictory) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }
      if (e.key >= '1' && e.key <= '9') {
        handleDigitInput(Number(e.key) as Digit);
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        handleErase();
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        setNotesMode((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (selectedCell !== null) {
        if (e.key === 'ArrowUp' && selectedCell >= 9) {
          e.preventDefault();
          setSelectedCell(selectedCell - 9);
        } else if (e.key === 'ArrowDown' && selectedCell < 72) {
          e.preventDefault();
          setSelectedCell(selectedCell + 9);
        } else if (e.key === 'ArrowLeft' && selectedCell % 9 > 0) {
          e.preventDefault();
          setSelectedCell(selectedCell - 1);
        } else if (e.key === 'ArrowRight' && selectedCell % 9 < 8) {
          e.preventDefault();
          setSelectedCell(selectedCell + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFocused, paused, showVictory, selectedCell, handleDigitInput, handleErase, handleUndo]);

  const errorCells = useMemo(() => {
    if (!progress || !puzzle) return new Set<number>();
    return getVisibleErrorCells(progress.values, puzzle.solution, settings.mistakeMode);
  }, [progress, puzzle, settings.mistakeMode]);

  const remainingCounts = useMemo(
    () =>
      progress
        ? getRemainingDigitCounts(progress.values)
        : { 1: 9, 2: 9, 3: 9, 4: 9, 5: 9, 6: 9, 7: 9, 8: 9, 9: 9 },
    [progress]
  );

  const handleBack = useCallback(() => {
    const curr = progressRef.current;
    const puz = puzzleRef.current;
    if (curr && puz && hasAnyProgress(curr, puz)) {
      saveProgress({ ...curr, updatedAt: new Date().toISOString() });
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, [router, saveProgress]);

  const autoCandidatesMode = Boolean(progress?.autoCandidatesEnabled);
  const displayedCandidates = useMemo(
    () => (progress ? getDisplayedCandidates(progress) : new Array<number>(81).fill(0)),
    [progress]
  );

  // Compute responsive layout & crisp board pixel size divisible by 9
  const isLandscape = width > height && width >= 540;
  const safeH = height - insets.top - insets.bottom;
  const safeW = width - insets.left - insets.right;

  const boardSize = isLandscape
    ? Math.max(
        216,
        Math.floor(Math.min(safeH - 24, (safeW - 28) * 0.56, 540) / 9) * 9
      )
    : Math.floor(
        Math.min(safeW - 28, Math.max(252, safeH - (hint ? 360 : 265)), 441) / 9
      ) * 9;

  if (!puzzle || !progress) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <View style={styles.missing}>
          <Text style={[styles.missingTitle, { color: colors.ink }]}>
            Puzzle not found
          </Text>
          <Pressable
            onPress={handleBack}
            style={[styles.backBtnFallback, { backgroundColor: colors.accent }]}
          >
            <Text style={{ color: colors.accentContrast, fontFamily: FONTS.sansSemiBold }}>
              Go Back
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const topBarContent = (
    <View style={[styles.topBar, isLandscape && styles.topBarLandscape]}>
      <Pressable
        onPress={handleBack}
        hitSlop={12}
        style={({ pressed }) => [styles.topIconBtn, { opacity: pressed ? 0.5 : 1 }]}
        accessibilityRole="button"
        accessibilityLabel="Back"
      >
        <View pointerEvents="none">
          <ChevronLeft size={24} color={colors.ink} />
        </View>
      </Pressable>

      <View style={styles.titleBlock}>
        <Text style={[styles.eyebrow, { color: colors.inkMuted }]}>
          {progress.completed ? 'SOLVED · HARD' : 'NYT HARD'}
        </Text>
        <Text style={[styles.dateTitle, { color: colors.ink }]}>
          {formatDisplayDate(puzzle.date, 'short')}
        </Text>
      </View>

      <View style={styles.rightControls}>
        {settings.showTimer && (
          <Pressable
            disabled={progress.completed}
            onPress={() => setPaused((v) => !v)}
            style={[
              styles.timerPill,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.timerText, { color: colors.ink }]}>
              {formatTime(progress.elapsedSeconds)}
            </Text>
            {!progress.completed &&
              (paused ? (
                <Play size={12} color={colors.ink} fill={colors.ink} />
              ) : (
                <Pause size={12} color={colors.ink} />
              ))}
          </Pressable>
        )}
        <Pressable
          onPress={() => router.push('/settings')}
          hitSlop={10}
          style={({ pressed }) => [styles.topIconBtn, { opacity: pressed ? 0.5 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel="Settings"
        >
          <View pointerEvents="none">
            <Settings size={19} color={colors.ink} strokeWidth={1.8} />
          </View>
        </Pressable>
      </View>
    </View>
  );

  const boardContent = paused ? (
    <PauseOverlay
      boardSize={boardSize}
      elapsedSeconds={progress.elapsedSeconds}
      onResume={() => setPaused(false)}
      onRestart={handleRestart}
    />
  ) : (
    <SudokuBoard
      boardSize={boardSize}
      puzzle={puzzle.puzzle}
      values={progress.values}
      candidates={displayedCandidates}
      selectedCell={selectedCell}
      errorCells={errorCells}
      highlightMatchingDigits={settings.highlightMatchingDigits}
      hint={hint}
      hintStep={hintStep}
      onSelectCell={handleSelectCell}
    />
  );

  const hintContent =
    hint && !paused ? (
      <HintPanel
        hint={hint}
        step={hintStep}
        onExplain={handleExplainHint}
        onApply={handleApplyHint}
        onDismiss={() => {
          hintCountedRef.current = false;
          setHint(null);
          setHintStep(1);
        }}
      />
    ) : null;

  const controlsContent = (
    <>
      <ActionToolbar
        canUndo={progress.history.length > 0}
        notesMode={notesMode}
        autoCandidatesMode={autoCandidatesMode}
        disabled={paused || progress.completed}
        onUndo={handleUndo}
        onErase={handleErase}
        onToggleNotes={() => {
          setNotesMode((v) => !v);
          triggerSelectionHaptic(settings.hapticsEnabled);
        }}
        onAutoCandidates={handleAutoCandidates}
        onHint={handleRequestHint}
      />
      <NumberPad
        remainingCounts={remainingCounts}
        showRemainingCounts={settings.showRemainingCounts}
        notesMode={notesMode}
        layout={isLandscape ? 'grid' : 'row'}
        disabled={paused || progress.completed || selectedCell === null}
        onPressDigit={handleDigitInput}
      />
    </>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.bg }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      {isLandscape ? (
        <View style={styles.landscapeContainer}>
          <View style={styles.landscapeBoardCol}>{boardContent}</View>
          <ScrollView
            style={styles.landscapeSideCol}
            contentContainerStyle={styles.landscapeSideContent}
            showsVerticalScrollIndicator={false}
          >
            {topBarContent}
            {hintContent}
            <View style={styles.landscapeControls}>{controlsContent}</View>
          </ScrollView>
        </View>
      ) : (
        <View style={styles.container}>
          {topBarContent}
          <View style={styles.boardSection}>{boardContent}</View>
          {hintContent && <View style={styles.hintWrap}>{hintContent}</View>}
          <View style={styles.controlsSection}>{controlsContent}</View>
        </View>
      )}

      <VictoryModal
        visible={showVictory}
        date={puzzle.date}
        elapsedSeconds={progress.elapsedSeconds}
        hintsUsed={progress.hintsUsed}
        mistakesCount={progress.mistakesCount}
        isPersonalBest={isPersonalBest}
        onNextPuzzle={() => {
          setShowVictory(false);
          const next = pickRandomUnsolved(puzzles, progressByDate, puzzle.date);
          if (next) {
            router.replace(`/game/${next.date}`);
          } else {
            router.replace('/(tabs)/archive');
          }
        }}
        onViewRanks={() => {
          setShowVictory(false);
          router.replace({
            pathname: '/(tabs)/leaderboard',
            params: { date: puzzle.date },
          });
        }}
        onBackToArchive={() => {
          setShowVictory(false);
          router.replace('/(tabs)/archive');
        }}
        onClose={() => setShowVictory(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 12,
  },
  landscapeContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 16,
  },
  landscapeBoardCol: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  landscapeSideCol: {
    flex: 1,
    maxWidth: 340,
  },
  landscapeSideContent: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  landscapeControls: {
    gap: 10,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  topBarLandscape: {
    maxWidth: 340,
    minHeight: 42,
  },
  topIconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  titleBlock: {
    alignItems: 'center',
    flex: 1,
  },
  eyebrow: {
    fontFamily: FONTS.sansBold,
    fontSize: 9,
    letterSpacing: 1.2,
  },
  dateTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 18,
  },
  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  timerText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  boardSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hintWrap: {
    marginBottom: 8,
  },
  controlsSection: {
    gap: 10,
    paddingTop: 4,
  },
  missing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  missingTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 22,
  },
  backBtnFallback: {
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 10,
  },
});

