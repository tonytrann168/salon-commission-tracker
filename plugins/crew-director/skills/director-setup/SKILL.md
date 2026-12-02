---
name: director-setup
description: Set up or repair the director crew on this machine. Installs and logs in to the Codex CLI (ChatGPT) and muse-cli (muse.ai agent), plus ffmpeg, then verifies them. Use when the user says "set up the crew", "set up director", "/crew-check", or when the director skill finds Codex or Muse missing, logged out or expired.
---

# Director setup

Goal: Codex and Muse both show READY in the crew check. Work top to bottom and stop at the
first step that fails. Ask before installing anything. **The user does every login
themselves.** Never ask them to paste a password, token or cookie into the chat, and never
print credential files.

Scripts: `${CLAUDE_PLUGIN_ROOT}/scripts` (or the folder two levels up from this file, plus
`/scripts`). Call it `$S`.

## 0. Where are we?

```
python "$S/check_crew.py" --live
```

- Note the OS. Windows commands differ (shown below).
- If `cloud_session` is true, this is a temporary cloud machine. Tell the user that Codex and
  Muse are meant for their own computer: logins would have to be redone each session,
  and a muse.ai browser cookie should not be stored in a cloud environment. Offer to continue
  with Claude alone, or to set it up on their PC.

## 1. Python 3.10+

If `python_ok` is false: Windows `winget install Python.Python.3.12`; Mac `brew install python`;
Linux, the package manager. Then open a new terminal.

## 2. Codex (ChatGPT)

Needs Node.js 18+ (`node --version`; Windows `winget install OpenJS.NodeJS.LTS`, Mac
`brew install node`).

```
npm i -g @openai/codex
codex --version
```

Login: the user runs **`codex login`** in their own terminal and signs in with their ChatGPT
account in the browser that opens. (In Claude Code they can type `! codex login` to run it
themselves.) Image generation needs a **paid** ChatGPT plan.
Check: `codex login status`.

The Codex desktop app (Windows Store) also works if its `codex` command is on PATH; otherwise
set `CODEX_BIN` to the full path of `codex.exe`.

## 3. Muse (muse.ai)

The user needs a muse.ai account with an agent. Install the CLI (any one of these):

```
uv tool install muse-cli        # recommended (install uv: https://docs.astral.sh/uv/)
pipx install muse-cli
pip install --user muse-cli
```

Check: `muse-cli --help`. The command is `muse-cli`, not `muse`.

Login borrows the user's browser login to muse.ai and saves it to
`~/.config/muse-cli/cookies.txt`, readable only by them. The user does it:

- **Firefox** (easiest on any OS): log in at https://muse.ai in Firefox, then run
  `muse-cli auth export`.
- **Mac with Chrome, Brave, Arc or Edge**: log in at https://muse.ai, run `muse-cli auth export`,
  and click **Allow** on the keychain prompt.
- **Windows or Linux with Chrome**: either use Firefox as above, or follow muse-cli's own
  guide (`muse-cli auth export --help`; it uses `npm i -g agent-browser` and Chrome's
  remote-debugging switch), or copy the cookies by hand: Chrome DevTools (F12) → Application →
  Cookies → https://muse.ai, then save a single line `hatch_sess=...; other=...` into
  `%USERPROFILE%\.config\muse-cli\cookies.txt` (Windows) or `~/.config/muse-cli/cookies.txt`.
  The user does this themselves in a text editor, not in the chat.

Check: `muse-cli status` prints JSON with the agent's VM id. When a later command says
"auth error", the cookie expired: repeat the login.

Uploads need a Python that can `import muse_cli`. The crew check reports it as
`upload_python`. If it's null, set `MUSE_PYTHON` to the `python` inside muse-cli's tool
environment (`uv tool dir` shows where it is).

## 4. ffmpeg (optional, for reviewing video)

Windows `winget install Gyan.FFmpeg`; Mac `brew install ffmpeg`; Linux `apt install ffmpeg`.

## 5. Verify

```
python "$S/check_crew.py" --live
```

Report a short table: Claude / Codex / Muse / ffmpeg with READY or what is still missing.
Optionally do a cheap smoke test, but only with the user's OK because it uses their quota:
`board.py init "crew smoke test"`, add one Codex task ("write hello.txt containing hi") and
one Muse task ("reply with the word ready"), dispatch both, and check the outputs.
