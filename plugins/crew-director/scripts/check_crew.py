"""Report which crew members are ready on this machine.

  check_crew.py [--live]

--live also asks each service whether you are logged in (`codex login status`,
`muse-cli status`). Never prints credentials.
Prints JSON plus a one-line summary per member.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import find_bin, utf8_stdio  # noqa: E402


def run(cmd, timeout=60):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           timeout=timeout, env=dict(os.environ, MUSE_NO_UPDATE_CHECK="1"))
        return r.returncode, (r.stdout + r.stderr).strip()
    except (OSError, subprocess.TimeoutExpired) as e:
        return 99, str(e)


def main():
    utf8_stdio()
    ap = argparse.ArgumentParser()
    ap.add_argument("--live", action="store_true")
    a = ap.parse_args()
    rep = {"os": f"{platform.system()} {platform.release()}", "python": platform.python_version(),
           "python_ok": sys.version_info >= (3, 10)}

    codex = find_bin("codex", "CODEX_BIN")
    c = {"installed": bool(codex), "path": codex}
    if codex:
        c["version"] = run([codex, "--version"], 30)[1].splitlines()[-1:] or None
        if a.live:
            code, txt = run([codex, "login", "status"], 30)
            c["logged_in"] = code == 0 and "not logged in" not in txt.lower()
            c["login_status"] = txt.splitlines()[0][:120] if txt else ""
    rep["codex"] = c

    muse = find_bin("muse-cli", "MUSE_CLI_BIN")
    cookies = Path.home() / ".config" / "muse-cli" / "cookies.txt"
    m = {"installed": bool(muse), "path": muse, "login_saved": cookies.is_file() and cookies.stat().st_size > 0}
    if muse:
        from muse_task import muse_python  # noqa: PLC0415
        m["upload_python"] = muse_python(muse)
        if a.live:
            code, txt = run([muse, "status"], 90)
            m["logged_in"] = code == 0
            if code == 0:
                try:
                    d = json.loads(txt)
                    m["agent"] = {k: d.get(k) for k in ("vm_id", "chats", "unread") if k in d}
                except ValueError:
                    pass
            else:
                m["error"] = txt[-300:]
    rep["muse"] = m

    rep["ffmpeg"] = bool(find_bin("ffmpeg", "FFMPEG_BIN")) and bool(find_bin("ffprobe", "FFPROBE_BIN"))
    rep["cloud_session"] = bool(os.environ.get("CLAUDE_CODE_REMOTE"))

    print(json.dumps(rep, indent=2))
    def mark(ok): return "READY" if ok else "MISSING"
    codex_ok = c["installed"] and c.get("logged_in", True)
    muse_ok = m["installed"] and m["login_saved"] and m.get("logged_in", True)
    print(f"\nClaude (director): READY")
    print(f"Codex  (ChatGPT):  {mark(codex_ok)}" + ("" if a.live or not c["installed"] else " (login not checked; use --live)"))
    print(f"Muse   (muse.ai):  {mark(muse_ok)}" + ("" if a.live or not m["installed"] else " (login not checked; use --live)"))
    print(f"ffmpeg (checks):   {'READY' if rep['ffmpeg'] else 'MISSING (optional)'}")


if __name__ == "__main__":
    main()
