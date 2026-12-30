import { describe, expect, it } from 'vitest';
import rawPuzzles from '../../data/nyt-hard-puzzles.json';
import type { PuzzleTuple } from '../../engine/types';
import { parseNytHtml, parseSdkText } from '../nytSync';

const sample = (rawPuzzles as PuzzleTuple[])[0];

describe('NYT Sync Parsers', () => {
  it('parses window.gameData HTML payload for Hard puzzle', () => {
    const [, puzzle, solution] = sample;
    const gameData = {
      displayDate: 'December 29, 2026',
      hard: {
        print_date: '2026-12-29',
        difficulty: 'Hard',
        puzzle_data: {
          puzzle: puzzle.split('').map(Number),
          solution: solution.split('').map(Number),
        },
      },
    };
    const html = `<html><head><script>window.gameData = ${JSON.stringify(gameData)}</script></head></html>`;
    const parsed = parseNytHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed!.date).toBe('2026-12-29');
    expect(parsed!.puzzle).toBe(puzzle);
    expect(parsed!.solution).toBe(solution);
    expect(parsed!.source).toBe('live');
  });

  it('parses .sdk text format and derives verified unique solution', () => {
    const [, puzzle, solution] = sample;
    const rows: string[] = [];
    for (let r = 0; r < 9; r++) {
      rows.push(puzzle.slice(r * 9, r * 9 + 9).replace(/0/g, '.'));
    }
    const sdk = `#SNew York Times\n#B29-12-2026\n${rows.join('\n')}\n`;

    const parsed = parseSdkText(sdk, '2026-12-29');
    expect(parsed).not.toBeNull();
    expect(parsed!.date).toBe('2026-12-29');
    expect(parsed!.puzzle).toBe(puzzle);
    expect(parsed!.solution).toBe(solution);
  });

  it('returns null for malformed HTML or invalid .sdk data', () => {
    expect(parseNytHtml('<html><body>no game data</body></html>')).toBeNull();
    expect(parseSdkText('#bad\n123', '2026-12-29')).toBeNull();
  });
});

