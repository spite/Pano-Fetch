#!/bin/bash
# Build the zip to upload to the Chrome Web Store.
#
# Chrome expects manifest.json at the root of the archive, so this zips the
# contents of src/ rather than src/ itself. Earlier releases were zipped on a
# Mac and carried ._ resource forks and .DS_Store; those are excluded here,
# since the store rejects unexpected files and they inflate the review surface.
set -euo pipefail

cd "$(dirname "$0")/.."

VERSION=$(node -p "require('./src/manifest.json').version")
OUT="archive/Pano-Fetch-${VERSION}.zip"

if [ -e "$OUT" ]; then
  echo "error: $OUT already exists. Bump the version in src/manifest.json." >&2
  exit 1
fi

# Ship exactly what is committed: refuse uncommitted edits and untracked files under src/.
if [ -n "$(git status --porcelain -- src)" ]; then
  echo "error: src/ has uncommitted or untracked changes:" >&2
  git status --short -- src >&2
  exit 1
fi

mkdir -p archive

python3 - "$OUT" <<'PY'
import os, sys, zipfile

out = sys.argv[1]
root = "src"
skip_names = {".DS_Store", "Thumbs.db"}

with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort()
        for name in sorted(filenames):
            if name in skip_names or name.startswith("._"):
                continue
            path = os.path.join(dirpath, name)
            # Paths are relative to src/, so manifest.json lands at the root.
            # A fixed timestamp makes the same source produce the same bytes.
            info = zipfile.ZipInfo(os.path.relpath(path, root).replace(os.sep, "/"), date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            with open(path, "rb") as f:
                z.writestr(info, f.read())

with zipfile.ZipFile(out) as z:
    names = z.namelist()
    assert "manifest.json" in names, "manifest.json must be at the archive root"
    print(f"{out}  ({len(names)} files, {os.path.getsize(out) / 1024:.0f} KB)")
    for n in names:
        print(f"  {n}")
PY
