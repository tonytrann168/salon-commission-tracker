"""Shared helpers for the crew-director scripts (standard library only)."""
from __future__ import annotations

import datetime as _dt
import glob
import json
import os
import re
import shutil
import sys
from pathlib import Path

BOARD = "board.json"
STATUSES = ("todo", "doing", "review", "done", "failed", "blocked")
ASSIGNEES = ("claude", "codex", "muse", "user")


def now() -> str:
    return _dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def slugify(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s[:60] or "project"


def projects_home() -> Path:
    """Where projects live: $DIRECTOR_HOME, else ./director-projects."""
    env = os.environ.get("DIRECTOR_HOME")
    return Path(env).expanduser() if env else Path.cwd() / "director-projects"


def resolve_project(ref: str) -> Path:
    """Accept a project folder path or a slug under projects_home()."""
    p = Path(ref).expanduser()
    if (p / BOARD).is_file():
        return p.resolve()
    q = projects_home() / ref
    if (q / BOARD).is_file():
        return q.resolve()
    die(f"no director project at '{ref}' (looked for {p / BOARD} and {q / BOARD})")


def load_board(proj: Path) -> dict:
    with open(proj / BOARD, encoding="utf-8") as f:
        return json.load(f)


def save_board(proj: Path, board: dict) -> None:
    tmp = proj / (BOARD + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(board, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, proj / BOARD)


def get_task(board: dict, task_id: str) -> dict:
    for t in board["tasks"]:
        if t["id"].lower() == task_id.lower():
            return t
    die(f"no task '{task_id}' on the board (have: {', '.join(t['id'] for t in board['tasks']) or 'none'})")


def log(proj: Path, who: str, msg: str) -> None:
    with open(proj / "log.md", "a", encoding="utf-8") as f:
        f.write(f"- {now()} **{who}**: {msg}\n")


def latest_brief(proj: Path, task_id: str) -> Path:
    """tasks/<id>.md, or the highest revision tasks/<id>-r<N>.md if one exists."""
    tdir = proj / "tasks"
    base = tdir / f"{task_id}.md"
    revs = []
    for p in glob.glob(str(tdir / f"{task_id}-r*.md")):
        m = re.search(r"-r(\d+)\.md$", p)
        if m:
            revs.append((int(m.group(1)), Path(p)))
    if revs:
        return max(revs)[1]
    if base.is_file():
        return base
    die(f"no brief for {task_id}: write {base} first")


def find_bin(name: str, env_var: str) -> str | None:
    override = os.environ.get(env_var)
    if override:
        return override if (Path(override).exists() or shutil.which(override)) else None
    for cand in (name, name + ".cmd", name + ".exe"):
        hit = shutil.which(cand)
        if hit:
            return hit
    return None


def snapshot(folder: Path) -> dict:
    out = {}
    if folder.is_dir():
        for p in folder.rglob("*"):
            if p.is_file():
                try:
                    st = p.stat()
                    out[str(p)] = (st.st_size, st.st_mtime)
                except OSError:
                    pass
    return out


def changed_files(before: dict, after: dict) -> list[str]:
    return sorted(p for p, sig in after.items() if before.get(p) != sig)


def emit(obj) -> None:
    print(json.dumps(obj, indent=2, ensure_ascii=False))


def die(msg: str, code: int = 1):
    print(f"error: {msg}", file=sys.stderr)
    sys.exit(code)


def utf8_stdio() -> None:
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8", errors="replace")
        except Exception:  # noqa: BLE001
            pass
