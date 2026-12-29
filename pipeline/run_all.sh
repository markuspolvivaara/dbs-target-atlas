#!/usr/bin/env bash
# Rebuild every web asset from the source atlases.
#   1. fetch the needed files from the Lead-DBS data archive (range requests, ~250 MB)
#      and the HCP-1065 tract archive (590 MB, once); each must match its SHA-256 in pipeline/sources/sources.lock.json
#   2. build meshes, tracts, T1 volumes, coordinates, white-matter tracts
#   3. compress GLBs (quantization + meshopt)
#   4. write manifest.json and ATTRIBUTION.md
#   5. validate geometry against the sources (exit 1 on failure)
# Requires: Python >= 3.10 with pipeline/requirements.txt, Node >= 20 with `npm install` done.
set -euo pipefail
cd "$(dirname "$0")/.."
PY="${PYTHON:-pipeline/.venv/bin/python}"
# Blender: BLENDER, else the MacBook's copy in .tools/, else the one on the PATH (Linux)
if [ -z "${BLENDER:-}" ]; then
  if [ -x .tools/Blender.app/Contents/MacOS/Blender ]; then BLENDER=.tools/Blender.app/Contents/MacOS/Blender; else BLENDER="$(command -v blender || true)"; fi
fi
[ -n "$BLENDER" ] || { echo "Blender not found: set BLENDER=/path/to/blender" >&2; exit 1; }
"$PY" -I pipeline/fetch_sources.py
# (the medial lemniscus is laid into the brainstem section's fitted model, so that model is exported first)
"$BLENDER" --factory-startup -b -noaudio \
    pipeline/data/raw/zanatomy/Z-Anatomy/Startup.blend --python pipeline/brainstem_export.py
"$PY" -I -W ignore pipeline/build.py
"$PY" -I -W ignore pipeline/wm_measure.py       # what the white-matter cards say of the atlas bundles, from the atlas's files
node pipeline/compress.mjs
"$PY" -I -W ignore pipeline/manifest.py
"$PY" -I -W ignore pipeline/validate.py
# skull base section (needs Blender in .tools/ or BLENDER=/path/to/blender, and the Z-Anatomy package in pipeline/data/raw/zanatomy)
"$BLENDER" --factory-startup -b -noaudio \
    pipeline/data/raw/zanatomy/Z-Anatomy/Startup.blend --python pipeline/skullbase_export.py
"$PY" -I -W ignore pipeline/skullbase_build.py
node pipeline/compress.mjs
"$PY" -I -W ignore pipeline/skullbase_build.py finalize
# cortex section (Destrieux labels on the Lead-DBS template surface; definition texts read from the Z-Anatomy file in Blender)
"$BLENDER" --factory-startup -b -noaudio \
    pipeline/data/raw/zanatomy/Z-Anatomy/Startup.blend --python pipeline/cortex_texts.py
"$PY" -I -W ignore pipeline/cortex_build.py
node pipeline/compress.mjs cortex
"$PY" -I -W ignore pipeline/cortex_build.py finalize
# spine section (TotalSegmentator in its own environment: python -m venv pipeline/.venv-seg && pipeline/.venv-seg/bin/pip install "TotalSegmentator==2.*";
# the main task takes about an hour on Apple silicon, longer on CPU)
pipeline/.venv-seg/bin/python -I pipeline/spine_segment.py
"$PY" -I -W ignore pipeline/spine_verify.py total vertebrae_body
"$PY" -I -W ignore pipeline/spine_build.py
node pipeline/compress.mjs spine
"$PY" -I -W ignore pipeline/spine_build.py finalize
"$PY" -I -W ignore pipeline/spine_screw.py      # virtual screw: pedicles, start positions, bone distance fields
"$PY" -I pipeline/spine_published.py            # published pedicle values, from the papers' tables
"$PY" -I -W ignore pipeline/winding_check.py         # every mesh wound outward (the viewer draws the side a triangle faces)
