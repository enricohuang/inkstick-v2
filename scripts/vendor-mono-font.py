#!/usr/bin/env python3
"""Generate the bundled monospace face from the pinned public font and license."""
import argparse
from hashlib import sha256
from pathlib import Path
from fontTools.ttLib import TTFont

parser = argparse.ArgumentParser()
parser.add_argument("source", type=Path, help="Directory with IBMPlexMono-Regular.ttf and OFL.txt")
source = parser.parse_args().source
destination = Path(__file__).resolve().parent.parent / "assets" / "fonts"

font_path = source / "IBMPlexMono-Regular.ttf"
license_path = source / "OFL.txt"
if sha256(font_path.read_bytes()).hexdigest() != "6a3412f058c7d8dfd9170c41e85ade48e5156ecb89356110ca57a0a27734af46":
    raise ValueError("Unexpected IBM Plex Mono source hash")
if sha256(license_path.read_bytes()).hexdigest() != "7e6b2818edbd8f6a01ae80641cc8f16a51080d08fb4e532be3a0b6f74adb07da":
    raise ValueError("Unexpected IBM Plex Mono license hash")

license_text = license_path.read_text(encoding="utf-8")
font = TTFont(font_path, recalcTimestamp=False)
font["head"].created = 0
font["head"].modified = 0

# SIL OFL 1.1 condition 3 reserves Plex for the upstream name.
# Use the renamed family in every display name record and embedded SVG.
names = {
    1: "Inkstick Mono",
    2: "Regular",
    3: "Inkstick Mono Regular",
    4: "Inkstick Mono Regular",
    6: "InkstickMono-Regular",
    16: "Inkstick Mono",
    17: "Regular",
}
for record in font["name"].names:
    if record.nameID in names:
        record.string = names[record.nameID].encode(record.getEncoding())
font["name"].setName(license_text, 13, 3, 1, 0x409)
font["name"].setName("https://openfontlicense.org", 14, 3, 1, 0x409)
font.save(destination / "InkstickMono-Regular.ttf")
notice = "\n".join(line.rstrip() for line in license_text.splitlines()) + "\n"
(destination / "Mono-OFL.txt").write_text(notice, encoding="utf-8", newline="\n")
