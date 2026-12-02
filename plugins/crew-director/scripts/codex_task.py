"""Hand a task to Codex (ChatGPT) through the Codex CLI and collect the result.

  codex_task.py <project> <task-id> [--workdir DIR] [--image FILE ...]
                [--model M] [--sandbox workspace-write|read-only] [--timeout SEC]
                [--brief FILE]

The brief is tasks/<id>.md (or its latest revision tasks/<id>-rN.md).
By default Codex works in outputs/<id>/, with the task's inputs copied to
outputs/<id>/inputs/. Use --workdir to point Codex at an existing repo
(it WILL edit files there; use a git branch or worktree).
Writes outputs/<id>/report.md (Codex's final message) and codex.log.
Prints a JSON summary. Exit code 0 = Codex finished, not that the work is good:
the director still reviews it.
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import (changed_files, die, emit, find_bin, get_task, latest_brief, load_board, log,  # noqa: E402
                     resolve_project, save_board, snapshot, utf8_stdio)

PREAMBLE = """You are a crew member on a project run by Claude, the project director.
Project: {name}
Task {tid}: {title}

Rules:
- Work only inside your working folder: {workdir}. Do not touch anything outside it.
- Input files for this task (if any) are in ./inputs/ or listed in the brief.
- Save every deliverable with the exact file name the brief asks for.
- If you create images with your built-in image generation tool and it saves them
  somewhere else (for example ~/.codex/generated_images), copy them into this folder
  under the requested names.
- Do not ask questions; the director cannot answer mid-task. Make a sensible choice,
  and note it in your report.
- Finish with a short report: files you produced (paths), key decisions, and anything
  you could not do or are unsure about.

=== BRIEF FROM THE DIRECTOR ===
"""


def main():
    utf8_stdio()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("project"); ap.add_argument("task")
    ap.add_argument("--workdir"); ap.add_argument("--image", action="append", default=[])
    ap.add_argument("--model"); ap.add_argument("--sandbox", default="workspace-write")
    ap.add_argument("--timeout", type=int, default=1800); ap.add_argument("--brief")
    a = ap.parse_args()

    codex = find_bin("codex", "CODEX_BIN")
    if not codex:
        die("Codex CLI not found. Install with `npm i -g @openai/codex` and run `codex login` "
            "(or set CODEX_BIN). See the director-setup skill.")

    proj = resolve_project(a.project)
    board = load_board(proj)
    task = get_task(board, a.task)
    tid = task["id"]
    brief = Path(a.brief) if a.brief else latest_brief(proj, tid)
    out = proj / "outputs" / tid
    out.mkdir(parents=True, exist_ok=True)

    workdir = Path(a.workdir).expanduser().resolve() if a.workdir else out
    if not workdir.is_dir():
        die(f"workdir does not exist: {workdir}")
    if not a.workdir and task["inputs"]:
        idir = out / "inputs"
        idir.mkdir(exist_ok=True)
        for rel in task["inputs"]:
            src = (proj / rel) if not Path(rel).is_absolute() else Path(rel)
            if not src.is_file():
                die(f"input not found: {src}")
            shutil.copy2(src, idir / src.name)

    images = []
    for img in a.image:
        p = Path(img)
        p = p if p.is_absolute() else (proj / p)
        if not p.is_file():
            die(f"--image not found: {p}")
        images.append(str(p.resolve()))

    prompt = PREAMBLE.format(name=board["name"], tid=tid, title=task["title"], workdir=workdir) \
        + brief.read_text(encoding="utf-8")
    report = out / "report.md"
    if report.exists():
        n = 1
        while (out / f"report-prev{n}.md").exists():
            n += 1
        report.rename(out / f"report-prev{n}.md")

    cmd = [codex, "exec", "--skip-git-repo-check", "--sandbox", a.sandbox, "-C", str(workdir),
           "--output-last-message", str(report)]
    if a.model:
        cmd += ["-m", a.model]
    for img in images:
        cmd += ["--image", img]
    cmd.append("-")  # prompt from stdin: avoids command-line length and quoting limits

    task["status"] = "doing"; task["attempts"] += 1
    save_board(proj, board)
    log(proj, "codex", f"{tid} dispatched (attempt {task['attempts']}, brief {brief.name})")

    before = snapshot(workdir)
    try:
        r = subprocess.run(cmd, input=prompt, capture_output=True, text=True, encoding="utf-8",
                           errors="replace", timeout=a.timeout)
        code, stdout, stderr = r.returncode, r.stdout, r.stderr
    except subprocess.TimeoutExpired as e:
        code, stdout, stderr = 124, (e.stdout or ""), (e.stderr or "") + f"\n[timed out after {a.timeout}s]"
        if isinstance(stdout, bytes):
            stdout = stdout.decode("utf-8", "replace")
        if isinstance(stderr, bytes):
            stderr = stderr.decode("utf-8", "replace")
    with open(out / "codex.log", "a", encoding="utf-8") as f:
        f.write(f"\n===== attempt {task['attempts']} exit {code} =====\n{stdout}\n--- stderr ---\n{stderr}\n")
    after = snapshot(workdir)
    files = [p for p in changed_files(before, after)
             if not p.endswith(("codex.log", "report.md")) and "report-prev" not in p]

    board = load_board(proj)
    task = get_task(board, tid)
    ok = code == 0
    task["status"] = "review" if ok else "failed"
    save_board(proj, board)
    log(proj, "codex", f"{tid} {'finished' if ok else f'FAILED (exit {code})'}; {len(files)} file(s) changed")

    hint = None
    low = (stderr + stdout).lower()
    if not ok:
        if "login" in low or "unauthorized" in low or "401" in low:
            hint = "Codex is not logged in: the user runs `codex login`."
        elif "rate limit" in low or "usage limit" in low or "429" in low:
            hint = "ChatGPT usage limit reached: wait, or reduce the batch."
        elif code == 124:
            hint = "Timed out: split the task or raise --timeout."
    emit({"task": tid, "ok": ok, "exit_code": code, "workdir": str(workdir),
          "report": str(report) if report.exists() else None, "files": files,
          "log": str(out / "codex.log"), "hint": hint,
          "stderr_tail": stderr[-800:] if not ok else None})
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
