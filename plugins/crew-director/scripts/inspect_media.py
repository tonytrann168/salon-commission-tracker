"""Inspect a video, audio or image file so the director can review it.

  inspect_media.py <file> [--frames N] [--out DIR]

Prints JSON with duration, resolution, aspect ratio, fps, codecs and audio.
For video it also saves N evenly spaced frames (default 4) as PNGs in DIR
(default <file folder>/frames-<name>/) so the director can look at them.
Needs ffprobe/ffmpeg.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from fractions import Fraction
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import die, emit, find_bin, utf8_stdio  # noqa: E402


def main():
    utf8_stdio()
    ap = argparse.ArgumentParser()
    ap.add_argument("file"); ap.add_argument("--frames", type=int, default=4); ap.add_argument("--out")
    a = ap.parse_args()
    ffprobe, ffmpeg = find_bin("ffprobe", "FFPROBE_BIN"), find_bin("ffmpeg", "FFMPEG_BIN")
    if not ffprobe:
        die("ffprobe not found. Install ffmpeg (Windows: `winget install Gyan.FFmpeg`, "
            "Mac: `brew install ffmpeg`, Linux: `apt install ffmpeg`).")
    f = Path(a.file).resolve()
    if not f.is_file():
        die(f"no such file: {f}")
    r = subprocess.run([ffprobe, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(f)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        die(f"ffprobe failed: {r.stderr[-400:]}")
    info = json.loads(r.stdout)
    fmt = info.get("format", {})
    v = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), None)
    au = next((s for s in info.get("streams", []) if s.get("codec_type") == "audio"), None)
    dur = float(fmt.get("duration") or 0)
    rep = {"file": str(f), "bytes": int(fmt.get("size") or f.stat().st_size), "format": fmt.get("format_name"),
           "duration_s": round(dur, 2) if dur else None}
    is_image = v is not None and (dur == 0 or fmt.get("format_name", "").endswith("_pipe")
                                  or v.get("codec_name") in ("png", "mjpeg", "webp", "gif") and dur < 0.1)
    if v:
        w, h = v.get("width"), v.get("height")
        rep.update(width=w, height=h, video_codec=v.get("codec_name"))
        if w and h:
            fr = Fraction(w, h)
            rep["aspect"] = f"{fr.numerator}:{fr.denominator}"
            rep["orientation"] = "portrait" if h > w else "landscape" if w > h else "square"
        try:
            rep["fps"] = round(float(Fraction(v.get("avg_frame_rate", "0/1"))), 2) or None
        except (ZeroDivisionError, ValueError):
            rep["fps"] = None
    rep["audio"] = ({"codec": au.get("codec_name"), "channels": au.get("channels"),
                     "sample_rate": au.get("sample_rate")} if au else None)
    rep["kind"] = "image" if is_image else "video" if v else "audio" if au else "other"

    if rep["kind"] == "video" and ffmpeg and dur > 0 and a.frames > 0:
        out = Path(a.out) if a.out else f.parent / f"frames-{f.stem}"
        out.mkdir(parents=True, exist_ok=True)
        frames = []
        for i in range(a.frames):
            t = dur * (i + 0.5) / a.frames
            dst = out / f"frame-{i + 1:02d}-{t:05.1f}s.png"
            subprocess.run([ffmpeg, "-y", "-v", "error", "-ss", f"{t:.2f}", "-i", str(f), "-frames:v", "1",
                            "-vf", "scale='min(720,iw)':-2", str(dst)], capture_output=True)
            if dst.exists():
                frames.append(str(dst))
        rep["frames"] = frames
    emit(rep)


if __name__ == "__main__":
    main()
