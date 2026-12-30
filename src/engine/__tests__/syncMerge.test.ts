import { describe, expect, it } from 'vitest';
import { mergeProgressMaps, mergeSingleProgress, progressesMatch } from '../syncMerge';
import type { GameProgress } from '../types';

function makeProgress(overrides: Partial<GameProgress> = {}): GameProgress {
  return {
    date: '2026-12-29',
    values: new Array<number>(81).fill(0),
    candidates: new Array<number>(81).fill(0),
    history: [],
    elapsedSeconds: 120,
    completed: false,
    hintsUsed: 0,
    mistakesCount: 0,
    autoCandidatesUsed: false,
    updatedAt: '2026-12-29T10:00:00.000Z',
    ...overrides,
  };
}

describe('syncMerge', () => {
  it('always prefers completed over incomplete', () => {
    const incomplete = makeProgress({
      completed: false,
      updatedAt: '2026-12-30T12:00:00.000Z',
    });
    const completed = makeProgress({
      completed: true,
      completedAt: '2026-12-29T08:00:00.000Z',
      updatedAt: '2026-12-29T08:00:00.000Z',
    });

    expect(mergeSingleProgress(incomplete, completed)).toBe(completed);
    expect(mergeSingleProgress(completed, incomplete)).toBe(completed);
  });

  it('prefers faster solve when both are completed', () => {
    const slower = makeProgress({
      completed: true,
      elapsedSeconds: 900,
      completedAt: '2026-12-29T08:00:00.000Z',
    });
    const faster = makeProgress({
      completed: true,
      elapsedSeconds: 600,
      completedAt: '2026-12-29T09:00:00.000Z',
    });

    expect(mergeSingleProgress(slower, faster)).toBe(faster);
    expect(mergeSingleProgress(faster, slower)).toBe(faster);
  });

  it('prefers cleaner solve on tied completed time', () => {
    const dirty = makeProgress({
      completed: true,
      elapsedSeconds: 600,
      hintsUsed: 2,
      mistakesCount: 1,
    });
    const clean = makeProgress({
      completed: true,
      elapsedSeconds: 600,
      hintsUsed: 0,
      mistakesCount: 0,
    });

    expect(mergeSingleProgress(dirty, clean)).toBe(clean);
  });

  it('prefers newer updatedAt between in-progress boards', () => {
    const older = makeProgress({
      updatedAt: '2026-12-29T09:00:00.000Z',
      elapsedSeconds: 100,
    });
    const newer = makeProgress({
      updatedAt: '2026-12-29T10:00:00.000Z',
      elapsedSeconds: 200,
    });

    expect(mergeSingleProgress(older, newer)).toBe(newer);
    expect(mergeSingleProgress(newer, older)).toBe(newer);
  });

  it('computes merged, toUpload, and changedLocally accurately', () => {
    const localOnly = makeProgress({ date: '2026-12-29', elapsedSeconds: 300 });
    const remoteOnly = makeProgress({ date: '2026-12-28', elapsedSeconds: 400 });
    const sharedLocal = makeProgress({
      date: '2026-12-27',
      completed: false,
      updatedAt: '2026-12-27T08:00:00.000Z',
    });
    const sharedRemote = makeProgress({
      date: '2026-12-27',
      completed: true,
      elapsedSeconds: 510,
      completedAt: '2026-12-27T09:00:00.000Z',
      updatedAt: '2026-12-27T09:00:00.000Z',
    });

    const identical = makeProgress({
      date: '2026-12-26',
      elapsedSeconds: 200,
    });

    const res = mergeProgressMaps(
      {
        '2026-12-29': localOnly,
        '2026-12-27': sharedLocal,
        '2026-12-26': identical,
      },
      {
        '2026-12-28': remoteOnly,
        '2026-12-27': sharedRemote,
        '2026-12-26': { ...identical },
      }
    );

    expect(Object.keys(res.merged).sort()).toEqual([
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
    ]);
    expect(res.merged['2026-12-27'].completed).toBe(true);
    expect(res.toUpload.map((p) => p.date)).toEqual(['2026-12-29']);
    expect(res.changedLocally).toBe(true);
  });

  it('detects autoCandidatesEnabled and autoEliminated changes in progressesMatch', () => {
    const base = makeProgress();
    const withAutoOn = makeProgress({ autoCandidatesEnabled: true });
    expect(progressesMatch(base, withAutoOn)).toBe(false);

    const elim = new Array<number>(81).fill(0);
    elim[5] = 1 << 2;
    const withElim = makeProgress({ autoEliminated: elim });
    expect(progressesMatch(base, withElim)).toBe(false);

    const withSameElim = makeProgress({ autoEliminated: elim.slice() });
    expect(progressesMatch(withElim, withSameElim)).toBe(true);
  });
});

