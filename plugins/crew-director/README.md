# crew-director

A Claude Code plugin where **Claude is the director** and two other AIs are the crew:

| Role | Who | Does |
|---|---|---|
| Director | **Claude** | Clarifies the goal, plans, splits the work, writes briefs, reviews every result, sends work back, integrates, delivers |
| Crew | **Codex** (ChatGPT, via the Codex CLI) | Code, ChatGPT image generation, second opinions |
| Crew | **Muse** (your muse.ai agent, via [muse-cli](https://github.com/nikships/muse-cli)) | Video, voiceover, images, long-running research and agent tasks |

Works for any kind of project: apps, videos, marketing kits, research.

## Install (Claude Code on your computer)

The repo is private, so your computer needs git access to GitHub first (for example
`gh auth login`, or Git Credential Manager on Windows). Then, in Claude Code:

```
/plugin marketplace add tonytrann168/crew-director
/plugin install crew-director@crew-director
```

Choose **user scope** so every project and chat can use it. Restart Claude Code, then say
**"set up the crew"** (or run `/crew-director:crew-check`).

Update later with `/plugin marketplace update crew-director`.

## Use

```
/crew-director:direct make a 15-second vertical promo video for our nail salon's holiday special
```

or just ask: *"Direct this: build a booking page, and have Codex make the hero image and
Muse a short video."*

Claude will check who is available, ask a few questions, show a plan (who does what and how
many paid runs), then brief, dispatch, review and deliver. Everything lands in
`director-projects/<project>/` in the current folder (set `DIRECTOR_HOME` to change this):

```
plan.md       the plan and acceptance criteria
board.json    tasks, assignees, status
log.md        who did what, when
tasks/        the briefs (T1.md, T1-r2.md ...)
inputs/       your files
outputs/T1/   each crew member's results and report
final/        the delivered work + README
```

## Requirements

- Claude Code, Python 3.10+
- Codex: `npm i -g @openai/codex`, then `codex login` (image generation needs a paid ChatGPT plan)
- Muse: a muse.ai account, `uv tool install muse-cli`, then `muse-cli auth export`
- Optional: ffmpeg (for checking videos)

Each Codex and Muse run uses your own ChatGPT and muse.ai quota. muse-cli is an unofficial
client and can break when muse.ai changes.

## Scripts

All in `scripts/`, standard-library Python, cross-platform:

| Script | Purpose |
|---|---|
| `check_crew.py [--live]` | Who is installed and logged in |
| `board.py` | Create projects, add and update tasks, show the board |
| `codex_task.py <project> <task>` | Run a brief through `codex exec` and collect the results |
| `muse_task.py <project> <task>` | Upload inputs, send the brief to Muse, download the results |
| `inspect_media.py <file>` | Video, audio or image specs, plus review frames |
