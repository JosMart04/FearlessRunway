# FearlessRunway — agent guide

Series-level Fearless Draft planner for League of Legends coaching staff.
Python 3.14 + DuckDB (`ingest/`), React + TypeScript + Vite (`web/`, from phase 2).
If `MASTER.md` exists locally, it is the source of truth: read the sections relevant to your task.

## Hard rules
- NEVER commit match data or anything derived that contains it (.zst, .jsonl, .duckdb,
  .parquet, copies of meta/). Data lives outside the repo at `STL_DATA_DIR`.
- NEVER commit `MASTER.md`. Never use `git add -A`; stage files by name.
- Repo fixtures are synthetic. Tests on real data are skipped when `STL_DATA_DIR` is missing.
- Join by GRID IDs, never by names. Trim names before display.
- Every number shown in the UI carries its sample size and league baseline.
- Describe, don't claim causation. No "why X lost" copy.
- The public demo ships aggregates and draft records only, never raw GRID events or coordinate lists.
- No team, league or Riot logos. Champion art stays behind `VITE_CHAMPION_ART`; the UI must look finished with it on or off.
- UI copy, code, comments, commits and public docs are in English.

## Commands
- `git config core.hooksPath .githooks`: enable the data-blocking hook, once per clone.
- `uv sync`: install dependencies.
- `uv run python -m ingest`: build `derived/runway.duckdb` from the data clone.
- `uv run python -m ingest.report`: compare the database with the reference numbers.
- `uv run pytest` and `uv run ruff check .`: run before every commit.

`STL_DATA_DIR` defaults to `../stl-hackathon-2026-grid-starter`. Set it explicitly when
working from a git worktree, where that relative path does not resolve.

## Workflow
- Check current docs before adding or using a library.
- Series rules live in `web/src/engine` as pure TypeScript with unit tests.
- If a reference number does not match, investigate and report; do not edit the test to pass.
- Verify UI work with screenshots at 1440px and 390px.
- Small commits. After each phase, add an entry to `AI_SHOWCASE.md`.
