# Brief templates

A crew member sees only the brief and its input files. Write so that a capable stranger
could do the job without asking anything.

## General template (`tasks/T<n>.md`)

```markdown
## Context
<2-4 sentences: the project, who it's for, and how this task fits.>

## Objective
<One sentence: what this task must achieve.>

## Inputs
- inputs/<file>: <what it is and how to use it>

## Deliverables
- <exact file name>: <format, size or length, content>

## Constraints
- <style, brand, tech stack, language, things to avoid>

## Acceptance criteria
- [ ] <checkable statement>
- [ ] <checkable statement>

## Report back
Files produced, decisions you made, anything you could not do.
```

## Codex: coding task

- Name the language, framework and versions; say which files to create or change.
- Say how to verify: "`npm test` passes", "running `python app.py` prints X".
- Give interfaces exactly (function signatures, API shapes, sample input and output).
- In an existing repo: "Only change files under src/payments/. Do not touch config or
  lockfiles. Do not commit."

## Codex: images

- One image per deliverable, with an exact file name: `shot-1.png`.
- State the size or aspect (`1080x1920, vertical 9:16`), the style (photoreal, flat
  illustration), the lighting, the palette, and what must NOT appear (no text, no logos).
- For a consistent person or product, attach the reference with `--image` and say
  "keep the face/product identical to the attached reference".
- For series: "Make shot-1 first, then use shot-1.png as the reference for shot-2 and
  shot-3 so the character stays the same."
- Remind it: "Use your built-in image generation tool. Copy the files into this folder."

## Muse: video

- Length in seconds, aspect ratio, resolution, number of shots, and what happens in each
  (camera, action, mood).
- Reference frames: "Use workspace/.../shot-1.png as the first frame of shot 1." Make one
  image-to-video clip per shot, joined with the transition you name. Don't morph faces
  between shots.
- Audio: voiceover script (exact words, voice and tone), music mood, or "no audio".
- "Send the final MP4 back as a file in this chat. Say which reference you used for which
  shot. If your video tool cannot take an image reference, say so."

## Muse: research or long-running work

- The question, the scope, the sources to prefer or avoid, and the output format
  (e.g. "a markdown file `findings.md` with a table of ... and links").
- A time or effort cap: "Spend no more than about 20 minutes."

## Revision brief (`tasks/T<n>-r2.md`)

```markdown
## Revision 2 of T<n>
Keep: <what was good, so it isn't lost>
Change:
1. <specific problem → specific fix>
2. ...
Everything else in the original brief still applies (repeat it below).

<original brief>
```

Repeat the original brief in full. The crew member may not remember the first round.
