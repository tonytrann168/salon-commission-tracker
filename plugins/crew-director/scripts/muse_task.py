"""Hand a task to the user's Muse agent (muse.ai) through muse-cli and collect the result.

  muse_task.py <project> <task-id> [--wait SEC] [--no-upload] [--main-chat]
               [--new-thread] [--brief FILE]

1. Uploads the task's inputs to the agent workspace: workspace/director/<slug>/<task>/
2. Sends the brief in the project's own Muse side chat (created on first use;
   --main-chat uses the main chat instead).
3. Waits for the reply and downloads any files it produced into outputs/<id>/.
Writes outputs/<id>/report.md (the reply text) and muse-reply.json.
Prints a JSON summary. The director still reviews the work.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import (die, emit, find_bin, get_task, latest_brief, load_board, log,  # noqa: E402
                     resolve_project, save_board, snapshot, changed_files, utf8_stdio)

HERE = Path(__file__).resolve().parent
MAX_MSG = 24000  # Windows command lines top out near 32K characters

PREAMBLE = """Task from Claude, the director of a project I am running with several AIs.
Project: {name}
Task {tid}: {title}

Please do the work below yourself, then reply with a short report: what you made,
which tools/models you used, and anything you could not do. Send generated images,
video or audio back as files in this chat. Do not ask follow-up questions; make a
sensible choice and mention it in the report.

=== BRIEF ===
"""


def muse_python(muse_bin: str | None) -> str | None:
    """Find a Python interpreter that can import muse_cli (pip, pipx or uv tool installs)."""
    cands = [sys.executable]
    if os.environ.get("MUSE_PYTHON"):
        cands.insert(0, os.environ["MUSE_PYTHON"])
    home = Path.home()
    tool_dirs = [
        home / ".local/share/uv/tools/muse-cli", home / "AppData/Roaming/uv/tools/muse-cli",
        home / ".local/pipx/venvs/muse-cli", home / ".local/share/pipx/venvs/muse-cli",
        home / "pipx/venvs/muse-cli",
    ]
    try:
        r = subprocess.run(["uv", "tool", "dir"], capture_output=True, text=True, timeout=10)
        if r.returncode == 0 and r.stdout.strip():
            tool_dirs.insert(0, Path(r.stdout.strip()) / "muse-cli")
    except (OSError, subprocess.TimeoutExpired):
        pass
    for d in tool_dirs:
        cands += [str(d / "bin" / "python"), str(d / "Scripts" / "python.exe")]
    if muse_bin and not muse_bin.lower().endswith((".exe", ".cmd")):
        try:
            first = open(muse_bin, encoding="utf-8", errors="replace").readline()
            if first.startswith("#!"):
                cands.append(first[2:].strip().split()[0])
        except OSError:
            pass
    for py in cands:
        if py and Path(py).exists():
            r = subprocess.run([py, "-c", "import muse_cli"], capture_output=True)
            if r.returncode == 0:
                return py
    return None


def run_muse(muse_bin, *args, timeout=None):
    env = dict(os.environ, PYTHONIOENCODING="utf-8", MUSE_NO_UPDATE_CHECK="1")
    return subprocess.run([muse_bin, *args], capture_output=True, text=True, encoding="utf-8",
                          errors="replace", env=env, timeout=timeout)


def find_key(obj, keys):
    if isinstance(obj, dict):
        for k in keys:
            if isinstance(obj.get(k), str) and obj[k]:
                return obj[k]
        for v in obj.values():
            hit = find_key(v, keys)
            if hit:
                return hit
    elif isinstance(obj, list):
        for v in obj:
            hit = find_key(v, keys)
            if hit:
                return hit
    return None


def reply_text(data) -> str:
    rep = data.get("reply") if isinstance(data, dict) else None
    if rep is None:
        return ""
    if isinstance(rep, str):
        return rep
    txt = find_key(rep, ("text", "content", "message", "body"))
    return txt or json.dumps(rep, indent=2, ensure_ascii=False)


def main():
    utf8_stdio()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("project"); ap.add_argument("task")
    ap.add_argument("--wait", type=int, default=900)
    ap.add_argument("--no-upload", action="store_true")
    ap.add_argument("--main-chat", action="store_true")
    ap.add_argument("--new-thread", action="store_true")
    ap.add_argument("--brief")
    a = ap.parse_args()

    muse = find_bin("muse-cli", "MUSE_CLI_BIN")
    if not muse:
        die("muse-cli not found. Install with `uv tool install muse-cli` (or pipx/pip) and log in "
            "with `muse-cli auth export` (or set MUSE_CLI_BIN). See the director-setup skill.")

    proj = resolve_project(a.project)
    board = load_board(proj)
    task = get_task(board, a.task)
    tid = task["id"]
    brief = Path(a.brief) if a.brief else latest_brief(proj, tid)
    out = proj / "outputs" / tid
    out.mkdir(parents=True, exist_ok=True)

    # 1. upload inputs
    uploaded = []
    if task["inputs"] and not a.no_upload:
        locals_ = []
        for rel in task["inputs"]:
            src = (proj / rel) if not Path(rel).is_absolute() else Path(rel)
            if not src.is_file():
                die(f"input not found: {src}")
            locals_.append(str(src.resolve()))
        py = muse_python(muse)
        if not py:
            die("found muse-cli but no Python that can import muse_cli for uploads. Set MUSE_PYTHON to "
                "the interpreter in muse-cli's environment, or rerun with --no-upload.")
        dest = f"workspace/director/{board['slug']}/{tid}"
        r = subprocess.run([py, str(HERE / "_muse_upload.py"), dest, *locals_], capture_output=True,
                           text=True, encoding="utf-8", errors="replace")
        try:
            uploaded = json.loads(r.stdout.strip().splitlines()[-1])["uploaded"]
        except (ValueError, KeyError, IndexError):
            die(f"upload to Muse failed: {(r.stdout + r.stderr)[-800:]}")
        log(proj, "muse", f"{tid}: uploaded {len(uploaded)} input file(s) to {dest}")

    # 2. thread
    thread = None
    if not a.main_chat:
        thread = None if a.new_thread else board.get("muse_thread")
        if not thread:
            r = run_muse(muse, "session-start", "--title", f"Director: {board['name']}"[:80], timeout=120)
            try:
                thread = find_key(json.loads(r.stdout), ("session_id", "id", "thread_id"))
            except ValueError:
                thread = None
            if thread:
                board["muse_thread"] = thread
                save_board(proj, board)
            else:
                print("warning: could not open a Muse side chat; using the main chat", file=sys.stderr)

    # 3. message
    msg = PREAMBLE.format(name=board["name"], tid=tid, title=task["title"]) \
        + brief.read_text(encoding="utf-8").strip()
    if uploaded:
        msg += "\n\nREFERENCE FILES (already in your workspace; use them, don't just read the text):\n"
        msg += "\n".join(f"- {u['path']}" for u in uploaded)
    if len(msg) > MAX_MSG:
        die(f"brief is {len(msg)} characters; keep Muse briefs under {MAX_MSG}. Put long material "
            "in an input file instead.")

    args = ["send", msg, "--wait", str(a.wait), "--download", str(out)]
    if thread:
        args += ["--thread", thread]

    board = load_board(proj); task = get_task(board, tid)
    task["status"] = "doing"; task["attempts"] += 1
    save_board(proj, board)
    log(proj, "muse", f"{tid} dispatched (attempt {task['attempts']}, brief {brief.name}, wait {a.wait}s)")

    before = snapshot(out)
    r = run_muse(muse, *args)
    err = r.stderr or ""
    if r.returncode != 0 and any(s in err for s in ("502", "503", "WebSocket", "timed out")):
        run_muse(muse, "wake", timeout=120)
        time.sleep(30)
        r = run_muse(muse, *args)
        err = r.stderr or ""

    data = {}
    try:
        data = json.loads(r.stdout) if r.stdout.strip() else {}
    except ValueError:
        data = {"raw_stdout": r.stdout}
    (out / "muse-reply.json").write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    text = reply_text(data)
    if text:
        (out / "report.md").write_text(text + "\n", encoding="utf-8")
    files = [p for p in changed_files(before, snapshot(out))
             if not p.endswith(("muse-reply.json", "report.md"))]

    ok = r.returncode == 0
    replied = bool(text)
    board = load_board(proj); task = get_task(board, tid)
    task["status"] = "review" if ok and (replied or files) else ("doing" if ok else "failed")
    save_board(proj, board)
    log(proj, "muse", f"{tid} " + ("replied" if replied else "no reply yet" if ok else f"FAILED (exit {r.returncode})")
        + f"; {len(files)} file(s) downloaded")

    hint = None
    low = err.lower()
    if not ok and ("auth" in low or "cookie" in low):
        hint = "muse.ai login expired: the user reruns `muse-cli auth export` (see director-setup)."
    elif not ok and any(s in err for s in ("502", "503", "WebSocket")):
        hint = "Muse server/agent not ready. Open https://muse.ai, wait for the agent, retry."
    elif ok and not replied:
        hint = ("Muse has not replied within --wait. The message landed; later run "
                f"`muse-cli history --thread {thread} --limit 5 --download {out}` "
                "or rerun with --wait longer. Do not resend the brief.")
    elif data.get("download_note"):
        hint = data["download_note"]
    emit({"task": tid, "ok": ok, "replied": replied, "thread": thread,
          "report": str(out / "report.md") if replied else None, "files": files,
          "uploaded": [u["path"] for u in uploaded], "hint": hint,
          "stderr_tail": err[-800:] if not ok else None})
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
