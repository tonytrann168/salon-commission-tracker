"""Project board for a directed project.

  board.py init "<name>" [--goal TEXT]        create director-projects/<slug>/
  board.py add <project> --title T --assignee claude|codex|muse|user
                         [--depends T1,T2] [--inputs a.png,b.txt]
  board.py set <project> <task> [--status S] [--note TEXT] [--inputs ...]
  board.py show <project>                     print the board (JSON)
  board.py ready <project>                    tasks whose dependencies are done
  board.py log <project> "<message>"          append to log.md as the director
  board.py list                               all projects under DIRECTOR_HOME

<project> is a folder path or a slug under $DIRECTOR_HOME (default ./director-projects).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import (ASSIGNEES, BOARD, STATUSES, die, emit, get_task, load_board, log, now,  # noqa: E402
                     projects_home, resolve_project, save_board, slugify, utf8_stdio)


def split(v):
    return [x.strip() for x in (v or "").split(",") if x.strip()]


def cmd_init(a):
    home = Path(a.home).expanduser() if a.home else projects_home()
    slug = slugify(a.name)
    proj = home / slug
    if (proj / BOARD).exists():
        die(f"project already exists: {proj}")
    for sub in ("tasks", "outputs", "inputs", "final"):
        (proj / sub).mkdir(parents=True, exist_ok=True)
    board = {"name": a.name, "slug": slug, "goal": a.goal or "", "created": now(),
             "muse_thread": None, "tasks": []}
    save_board(proj, board)
    (proj / "plan.md").write_text(
        f"# {a.name}\n\n## Goal\n{a.goal or '(fill in)'}\n\n## Deliverables and acceptance criteria\n\n"
        "## Tasks\n(see board.json)\n\n## Quota estimate\nCodex runs: ?  Muse runs: ?\n", encoding="utf-8")
    log(proj, "director", f"project created: {a.name}")
    emit({"project": str(proj), "slug": slug})


def cmd_add(a):
    proj = resolve_project(a.project)
    b = load_board(proj)
    if a.assignee not in ASSIGNEES:
        die(f"assignee must be one of {ASSIGNEES}")
    n = 1 + max([int(t["id"][1:]) for t in b["tasks"] if t["id"][1:].isdigit()] or [0])
    deps = split(a.depends)
    known = {t["id"] for t in b["tasks"]}
    for d in deps:
        if d not in known:
            die(f"unknown dependency {d}")
    t = {"id": f"T{n}", "title": a.title, "assignee": a.assignee, "status": "todo",
         "depends": deps, "inputs": split(a.inputs), "attempts": 0, "notes": []}
    b["tasks"].append(t)
    save_board(proj, b)
    log(proj, "director", f"added {t['id']} ({a.assignee}): {a.title}")
    emit(t)


def cmd_set(a):
    proj = resolve_project(a.project)
    b = load_board(proj)
    t = get_task(b, a.task)
    if a.status:
        if a.status not in STATUSES:
            die(f"status must be one of {STATUSES}")
        t["status"] = a.status
    if a.note:
        t["notes"].append(f"{now()} {a.note}")
    if a.inputs is not None:
        t["inputs"] = split(a.inputs)
    if a.assignee:
        t["assignee"] = a.assignee
    save_board(proj, b)
    log(proj, "director", f"{t['id']} -> {t['status']}" + (f": {a.note}" if a.note else ""))
    emit(t)


def cmd_show(a):
    proj = resolve_project(a.project)
    b = load_board(proj)
    b["path"] = str(proj)
    emit(b)


def cmd_ready(a):
    proj = resolve_project(a.project)
    b = load_board(proj)
    done = {t["id"] for t in b["tasks"] if t["status"] == "done"}
    emit([t for t in b["tasks"] if t["status"] == "todo" and set(t["depends"]) <= done])


def cmd_log(a):
    proj = resolve_project(a.project)
    log(proj, "director", a.message)
    print("logged")


def cmd_list(_a):
    home = projects_home()
    rows = []
    if home.is_dir():
        for p in sorted(home.iterdir()):
            if (p / BOARD).is_file():
                b = load_board(p)
                counts = {}
                for t in b["tasks"]:
                    counts[t["status"]] = counts.get(t["status"], 0) + 1
                rows.append({"slug": b["slug"], "name": b["name"], "path": str(p), "tasks": counts})
    emit({"home": str(home), "projects": rows})


def main():
    utf8_stdio()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("init"); p.add_argument("name"); p.add_argument("--goal"); p.add_argument("--home")
    p.set_defaults(fn=cmd_init)
    p = sub.add_parser("add"); p.add_argument("project"); p.add_argument("--title", required=True)
    p.add_argument("--assignee", required=True); p.add_argument("--depends"); p.add_argument("--inputs")
    p.set_defaults(fn=cmd_add)
    p = sub.add_parser("set"); p.add_argument("project"); p.add_argument("task")
    p.add_argument("--status"); p.add_argument("--note"); p.add_argument("--inputs"); p.add_argument("--assignee")
    p.set_defaults(fn=cmd_set)
    for name, fn in (("show", cmd_show), ("ready", cmd_ready)):
        p = sub.add_parser(name); p.add_argument("project"); p.set_defaults(fn=fn)
    p = sub.add_parser("log"); p.add_argument("project"); p.add_argument("message"); p.set_defaults(fn=cmd_log)
    sub.add_parser("list").set_defaults(fn=cmd_list)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
