"""The pre-commit hook must stop licensed data even when .gitignore is bypassed.

Every payload here is invented; none of it comes from the real dataset.
"""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

HOOKS_DIR = Path(__file__).resolve().parents[1] / ".githooks"

pytestmark = pytest.mark.skipif(shutil.which("git") is None, reason="git is not installed")


@pytest.fixture(scope="module")
def base_repo(tmp_path_factory):
    root = tmp_path_factory.mktemp("hook-repo")
    git(root, "init", "-q")
    git(root, "config", "user.name", "Test")
    git(root, "config", "user.email", "test@example.com")
    git(root, "config", "core.hooksPath", HOOKS_DIR.as_posix())
    return root


@pytest.fixture
def repo(base_repo):
    yield base_repo
    git(base_repo, "rm", "-r", "-q", "-f", "--cached", "--ignore-unmatch", ".")


def git(root, *args):
    # A hook runs with GIT_* variables set; drop them so this repo stays isolated.
    env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
    return subprocess.run(["git", *args], cwd=root, env=env, capture_output=True, text=True)


def commit(root, path, content):
    target = root / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    added = git(root, "add", "-f", "--", path)
    assert added.returncode == 0, added.stderr
    return git(root, "commit", "-q", "-m", "test")


BLOCKED = {
    "zstd by extension": ("sample.zst", b"anything"),
    "zstd renamed": ("notes.txt", b"\x28\xb5\x2f\xfd fake"),
    "duckdb by extension": ("sample.duckdb", b"anything"),
    "duckdb write-ahead log": ("sample.duckdb.wal", b"anything"),
    "duckdb renamed": ("cache.bin", b"\x00" * 8 + b"DUCK" + b"\x00" * 8),
    "parquet renamed": ("cache.dat", b"PAR1 fake"),
    "csv by extension": ("table.csv", b"a,b\n1,2\n"),
    "index table renamed": ("table.txt", b"title,series_id,game_id\nlol,1,x\n"),
    "event feed renamed": ("feed.json", b'{"id":"1","correlationId":"2","events":[]}\n'),
    "private notes": ("MASTER.md", b"# private"),
    "private notes, other case": ("docs/master.md", b"# private"),
    "derived data": ("derived/web/pools.json", b"{}"),
    "demo data": ("web/public/data/pools.json", b"{}"),
    "champion art": ("web/public/champions/ahri.webp", b"RIFF fake"),
    "build output": ("web/dist/data/pools.json", b"{}"),
    "vercel output": ("web/.vercel/output/static/pools.json", b"{}"),
    "local fixtures": ("tests/local/replay.json", b"{}"),
    "secrets": (".env.local", b"KEY=value"),
    "large file": ("big.txt", b"x" * (1024 * 1024 + 1)),
    "path with spaces": ("my data/sample file.zst", b"anything"),
}


@pytest.mark.parametrize(("path", "content"), BLOCKED.values(), ids=BLOCKED.keys())
def test_blocks(repo, path, content):
    result = commit(repo, path, content)
    assert result.returncode != 0
    assert "Commit blocked" in result.stderr
    assert path in result.stderr


ALLOWED = {
    "source code": ("ingest/reader.py", b'state = event["correlationId"]\n'),
    "settings": ("config/lineups.json", b'{"season": 2027}\n'),
    "env template": (".env.example", b"STL_DATA_DIR=\n"),
}


@pytest.mark.parametrize(("path", "content"), ALLOWED.values(), ids=ALLOWED.keys())
def test_allows(repo, path, content):
    result = commit(repo, path, content)
    assert result.returncode == 0, result.stderr
