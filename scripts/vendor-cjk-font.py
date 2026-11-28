#!/usr/bin/env python3
"""Generate Inkstick CJK subsets from the pinned Xiaolai SC source."""

import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path

import fontTools
from fontTools import subset
from fontTools.ttLib import TTFont


SOURCE_SHA256 = "17e58fb25e7a421b64ebea1c50104fadf752d9045fb102501434bce577e22b3f"
FONTTOOLS_VERSION = "4.62.1"
DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "fonts" / "cjk"


def rename(font, block):
    # SIL Open Font License 1.1, condition 3. Change the derivative
    # display names while retaining the source copyrights and license.
    family = f"Inkstick CJK {block:04X}"
    postscript = f"InkstickCJK{block:04X}"
    values = {name_id: family for name_id in (1, 3, 4, 16, 18, 21)}
    values.update({6: postscript, 17: "Regular", 22: "Regular"})
    for record in font["name"].names:
        if record.nameID in values:
            record.string = values[record.nameID].encode(record.getEncoding(), errors="replace")


def subset_options():
    # Preserve source shaping and naming records through FontTools 4.62.1.
    # https://fonttools.readthedocs.io/en/latest/subset/
    options = subset.Options()
    options.recalc_timestamp = False
    options.name_IDs = ["*"]
    options.name_legacy = True
    options.name_languages = ["*"]
    options.layout_features = ["*"]
    options.notdef_glyph = True
    options.notdef_outline = True
    return options


def generate(source, output):
    if sha256(source.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError("Use Xiaolai-Regular.ttf from the pinned Excalidraw revision.")
    if fontTools.__version__ != FONTTOOLS_VERSION:
        raise ValueError(f"Use FontTools {FONTTOOLS_VERSION} for reproducible subsets.")
    with TTFont(source, recalcTimestamp=False) as original:
        codes = sorted(original.getBestCmap())
        modified = original["head"].modified
    # Shared combining marks can remain with a base glyph in another
    # subset. Test the actual source cmap for each optional shared range.
    shared = {code for code in codes
              if 0x20 <= code < 0x7f or 0x300 <= code <= 0x36f or code in (0x3099, 0x309a)}
    blocks = defaultdict(list)
    for code in codes:
        blocks[code >> 8].append(code)

    output.mkdir(parents=True, exist_ok=True)
    chunks = {}
    for block, codepoints in blocks.items():
        key = f"{block:04x}"
        filename = f"{key}.ttf"
        path = output / filename
        with TTFont(source, recalcTimestamp=False) as font:
            worker = subset.Subsetter(options=subset_options())
            worker.populate(unicodes=set(codepoints) | shared)
            worker.subset(font)
            rename(font, block)
            font["head"].modified = modified
            font.save(path, reorderTables=True)
        data = path.read_bytes()
        chunks[key] = {"file": filename, "codepoints": codepoints, "bytes": len(data),
                       "sha256": sha256(data).hexdigest()}

    manifest = {"schemaVersion": 1, "family": "Inkstick CJK", "sourceSha256": SOURCE_SHA256,
                "characters": len(codes), "sharedCodepoints": sorted(shared), "chunks": chunks}
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"Generated {len(chunks)} subsets from {len(codes)} characters.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("font", type=Path, help="Pinned upstream Xiaolai-Regular.ttf")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    options = parser.parse_args()
    generate(options.font, options.output)
