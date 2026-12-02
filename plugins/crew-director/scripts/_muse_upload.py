"""Upload local files into the Muse agent's workspace. Run with a Python that has muse_cli.

  python _muse_upload.py <dest-folder-in-workspace> <file> [<file> ...]

Prints JSON: {"uploaded": [{"local": ..., "path": "workspace/...", "bytes": N}, ...]}
Uses muse-cli's saved login (~/.config/muse-cli/cookies.txt); never prints it.
"""
import base64
import json
import os
import sys
import time

CHUNK = 40 * 1024  # each gateway frame is capped near 64 KB including JSON + base64


def main():
    if len(sys.argv) < 3:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    dest_dir = sys.argv[1].strip("/")
    files = sys.argv[2:]
    from muse_cli import cli as mc  # noqa: PLC0415

    gw = None
    for attempt in range(2):
        try:
            gw = mc.connect(mc.load_config())
            break
        except Exception as e:  # noqa: BLE001
            if attempt == 0 and "auth" not in str(e).lower():
                import subprocess  # noqa: PLC0415
                subprocess.run([sys.executable, "-m", "muse_cli", "wake"], capture_output=True)
                time.sleep(30)
            else:
                print(json.dumps({"error": f"{e.__class__.__name__}: {e}"}))
                sys.exit(1)
    done = []
    try:
        for local in files:
            with open(local, "rb") as fh:
                data = fh.read()
            dest = f"{dest_dir}/{os.path.basename(local)}"
            if not data:
                gw.call_json("fs.write", body={"path": dest, "data_base64": "", "overwrite": True,
                                               "create_parent": True}, timeout=120)
            for i in range(0, len(data), CHUNK):
                gw.call_json("fs.write", body={
                    "path": dest,
                    "data_base64": base64.b64encode(data[i:i + CHUNK]).decode("ascii"),
                    "overwrite": i == 0, "append": i > 0, "create_parent": True,
                }, timeout=120)
            try:
                size = (gw.call_json("fs.stat", body={"path": dest}) or {}).get("size")
            except Exception:  # noqa: BLE001
                size = None
            if size is not None and int(size) != len(data):
                raise RuntimeError(f"upload of {dest} incomplete: {size}/{len(data)} bytes")
            done.append({"local": local, "path": dest, "bytes": len(data)})
    finally:
        try:
            gw.close()
        except Exception:  # noqa: BLE001
            pass
    print(json.dumps({"uploaded": done}))


if __name__ == "__main__":
    main()
