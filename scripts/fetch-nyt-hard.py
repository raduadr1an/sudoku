#!/usr/bin/env python3
"""Download, verify (unique solution), and bundle NYT Hard Sudoku puzzles.

Sources:
1. Abbe98/nyt-sudoku-scraper (2023-05-13 onward)
2. Live NYT Sudoku page (https://www.nytimes.com/puzzles/sudoku/hard)

Output:
  src/data/nyt-hard-puzzles.json
  Compact sorted (newest-first) JSON array of [date, puzzle81, solution81].
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "src" / "data" / "nyt-hard-puzzles.json"
ARCHIVE_REPO = "https://github.com/Abbe98/nyt-sudoku-scraper.git"
NYT_HARD_URL = "https://www.nytimes.com/puzzles/sudoku/hard"

FILENAME_RE = re.compile(r"^nyt-hard-(\d{4}-\d{2}-\d{2})\.sdk$")

# Precomputed bitmask tables
ROW_IDX = [i // 9 for i in range(81)]
COL_IDX = [i % 9 for i in range(81)]
BOX_IDX = [(i // 27) * 3 + (i % 9) // 3 for i in range(81)]
FULL_MASK = 0x1FF  # bits 0..8 for digits 1..9
BIT_TO_DIGIT = {1 << d: d + 1 for d in range(9)}


def solve_unique(puzzle81: str) -> tuple[int, str | None]:
    """Return (count_up_to_2, solution81_if_found) using bitmask MRV backtracking."""
    if len(puzzle81) != 81:
        return 0, None

    grid = [0] * 81
    row_mask = [0] * 9
    col_mask = [0] * 9
    box_mask = [0] * 9
    empties: list[int] = []

    for i, ch in enumerate(puzzle81):
        if ch in (".", "0"):
            empties.append(i)
            continue
        if not ("1" <= ch <= "9"):
            return 0, None
        d = ord(ch) - ord("1")
        bit = 1 << d
        r, c, b = ROW_IDX[i], COL_IDX[i], BOX_IDX[i]
        if (row_mask[r] & bit) or (col_mask[c] & bit) or (box_mask[b] & bit):
            return 0, None
        grid[i] = d + 1
        row_mask[r] |= bit
        col_mask[c] |= bit
        box_mask[b] |= bit

    solutions = 0
    first_solution: str | None = None

    def backtrack() -> None:
        nonlocal solutions, first_solution
        if solutions >= 2:
            return

        # Pick empty cell with fewest legal candidates (MRV)
        best_pos = -1
        best_mask = 0
        best_count = 10

        for pos, idx in enumerate(empties):
            if grid[idx] != 0:
                continue
            used = row_mask[ROW_IDX[idx]] | col_mask[COL_IDX[idx]] | box_mask[BOX_IDX[idx]]
            avail = FULL_MASK & ~used
            if avail == 0:
                return
            cnt = avail.bit_count()
            if cnt < best_count:
                best_count = cnt
                best_pos = idx
                best_mask = avail
                if cnt == 1:
                    break

        if best_pos == -1:
            solutions += 1
            if first_solution is None:
                first_solution = "".join(str(x) for x in grid)
            return

        r, c, b = ROW_IDX[best_pos], COL_IDX[best_pos], BOX_IDX[best_pos]
        mask = best_mask
        while mask:
            bit = mask & -mask
            mask ^= bit
            digit = BIT_TO_DIGIT[bit]
            grid[best_pos] = digit
            row_mask[r] |= bit
            col_mask[c] |= bit
            box_mask[b] |= bit

            backtrack()

            grid[best_pos] = 0
            row_mask[r] ^= bit
            col_mask[c] ^= bit
            box_mask[b] ^= bit

            if solutions >= 2:
                return

    backtrack()
    return solutions, first_solution


def parse_sdk(text: str) -> str | None:
    lines = [
        line.strip()
        for line in text.splitlines()
        if line.strip() and not line.strip().startswith("#")
    ]
    if len(lines) != 9:
        return None
    out: list[str] = []
    for line in lines:
        if len(line) != 9:
            return None
        for ch in line:
            if ch in (".", "0"):
                out.append("0")
            elif "1" <= ch <= "9":
                out.append(ch)
            else:
                return None
    return "".join(out)


def fetch_live_nyt_hard() -> tuple[str, str, str] | None:
    req = urllib.request.Request(
        NYT_HARD_URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
            )
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            html = resp.read().decode("utf-8", errors="replace")
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        print(f"[warn] Live NYT fetch failed: {exc}", file=sys.stderr)
        return None

    marker = "window.gameData = "
    idx = html.find(marker)
    if idx == -1:
        print("[warn] Could not locate window.gameData in NYT HTML", file=sys.stderr)
        return None

    decoder = json.JSONDecoder()
    try:
        data, _ = decoder.raw_decode(html[idx + len(marker) :])
    except json.JSONDecodeError as exc:
        print(f"[warn] Failed to decode NYT window.gameData: {exc}", file=sys.stderr)
        return None

    hard = data.get("hard")
    if not isinstance(hard, dict):
        return None
    print_date = hard.get("print_date")
    pdata = hard.get("puzzle_data") or {}
    puzzle_arr = pdata.get("puzzle")
    solution_arr = pdata.get("solution")
    if (
        not isinstance(print_date, str)
        or not re.match(r"^\d{4}-\d{2}-\d{2}$", print_date)
        or not isinstance(puzzle_arr, list)
        or len(puzzle_arr) != 81
        or not isinstance(solution_arr, list)
        or len(solution_arr) != 81
    ):
        return None

    puzzle81 = "".join(str(int(x)) for x in puzzle_arr)
    solution81 = "".join(str(int(x)) for x in solution_arr)
    return print_date, puzzle81, solution81


def main() -> int:
    raw_puzzles: dict[str, tuple[str, str | None]] = {}
    existing_count = 0
    parsed_count = 0
    skipped_count = 0

    if OUT_PATH.exists():
        try:
            existing_rows = json.loads(OUT_PATH.read_text(encoding="utf-8"))
            if isinstance(existing_rows, list):
                for row in existing_rows:
                    if (
                        isinstance(row, list)
                        and len(row) == 3
                        and all(isinstance(x, str) for x in row)
                    ):
                        raw_puzzles[row[0]] = (row[1], row[2])
                existing_count = len(raw_puzzles)
                print(f"Seeded {existing_count} existing puzzles from {OUT_PATH}.")
        except (OSError, json.JSONDecodeError) as exc:
            print(f"[warn] Could not read existing archive: {exc}", file=sys.stderr)

    with tempfile.TemporaryDirectory() as tmp:
        repo_dir = Path(tmp) / "nyt-sudoku-scraper"
        print(f"Cloning {ARCHIVE_REPO} ...")
        try:
            subprocess.run(
                ["git", "clone", "--depth", "1", ARCHIVE_REPO, str(repo_dir)],
                check=True,
                stdout=subprocess.DEVNULL,
            )
            sudoku_dir = repo_dir / "sudoku"
            for entry in sorted(sudoku_dir.iterdir()):
                m = FILENAME_RE.match(entry.name)
                if not m:
                    continue
                date_str = m.group(1)
                puzzle81 = parse_sdk(entry.read_text(encoding="utf-8", errors="replace"))
                if puzzle81 is None:
                    print(f"[skip] Failed to parse {entry.name}", file=sys.stderr)
                    skipped_count += 1
                    continue
                raw_puzzles[date_str] = (puzzle81, raw_puzzles.get(date_str, ("", None))[1])
                parsed_count += 1
        except (subprocess.CalledProcessError, OSError) as exc:
            print(f"[warn] Archive clone/parse failed: {exc}", file=sys.stderr)

    print(f"Parsed {parsed_count} archive .sdk files ({skipped_count} parse skips).")

    live = fetch_live_nyt_hard()
    if live is not None:
        live_date, live_puzzle, live_solution = live
        print(f"Fetched live NYT Hard puzzle for {live_date}.")
        raw_puzzles[live_date] = (live_puzzle, live_solution)

    verified: list[list[str]] = []
    invalid_count = 0

    for date_str in sorted(raw_puzzles.keys(), reverse=True):
        puzzle81, expected_sol = raw_puzzles[date_str]
        count, solved = solve_unique(puzzle81)
        if count != 1 or solved is None:
            print(f"[skip] {date_str}: non-unique or invalid (solutions={count})", file=sys.stderr)
            invalid_count += 1
            continue
        if expected_sol is not None and solved != expected_sol:
            print(f"[skip] {date_str}: solver mismatch vs NYT solution", file=sys.stderr)
            invalid_count += 1
            continue
        verified.append([date_str, puzzle81, solved])

    if existing_count > 0 and len(verified) < existing_count:
        print(
            f"[error] Refusing to shrink archive from {existing_count} to {len(verified)} puzzles.",
            file=sys.stderr,
        )
        return 1

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(verified, separators=(",", ":"))
    OUT_PATH.write_text(payload, encoding="utf-8")

    size_kb = os.path.getsize(OUT_PATH) / 1024
    newest = verified[0][0] if verified else "n/a"
    oldest = verified[-1][0] if verified else "n/a"
    print(
        f"Done! total_parsed={parsed_count}, valid_unique={len(verified)}, "
        f"skipped={skipped_count + invalid_count}, range={oldest}..{newest}, "
        f"size={size_kb:.1f} KB -> {OUT_PATH}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

