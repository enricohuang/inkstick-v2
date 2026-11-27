#!/usr/bin/env python3
"""Rebuild the bundled Excalifont derivative; needs fonttools and brotli."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

from fontTools.merge import Merger

parser = argparse.ArgumentParser()
parser.add_argument('checkout', type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
source = args.checkout / 'packages/excalidraw/fonts/Excalifont'
files = sorted(source.glob('*.woff2'))
if len(files) != 7:
    raise SystemExit('Expected the seven Excalifont subsets; review an upstream change before vendoring.')

font = Merger().merge([str(path) for path in files])
font.flavor = None
font.recalcTimestamp = False
font['head'].created = font['head'].modified = 0
# This is a merged/re-encoded derivative, so give it a distinct family name.
names = {1: 'Inkstick Excalifont', 2: 'Regular', 3: 'Inkstick Excalifont Regular',
         4: 'Inkstick Excalifont Regular', 6: 'InkstickExcalifont-Regular',
         16: 'Inkstick Excalifont', 17: 'Regular'}
for record in font['name'].names:
    if record.nameID in names:
        record.string = names[record.nameID].encode(record.getEncoding())
destination = root / 'assets/fonts/InkstickExcalifont-Regular.ttf'

notice = source.joinpath('index.ts').read_text()
license_text = notice.split('-----------------------------------------------------------', 1)[1]
license_text = '-----------------------------------------------------------' + license_text.split('licenseURL:', 1)[0]
font_notice = (
    'Copyright (c) 2024 by Excalidraw. All rights reserved.\n'
    'Original font: Excalifont. Derived family: Inkstick Excalifont.\n'
    'Manufacturer/designer: Your Own Font Foundry (Virgil); '
    'Ján Filípek / DizajnDesign (Excalifont, modifications).\n\n' + license_text.rstrip() + '\n')
# Also retain the complete notice inside the font embedded in standalone SVGs.
font['name'].setName(font_notice, 13, 3, 1, 0x409)
font['name'].setName('http://scripts.sil.org/OFL', 14, 3, 1, 0x409)
font.save(destination)
root.joinpath('assets/fonts/Excalifont-OFL.txt').write_text('\n'.join(line.rstrip() for line in font_notice.splitlines()) + '\n')

provenance = {
    'repository': 'https://github.com/excalidraw/excalidraw',
    'commit': subprocess.check_output(['git', '-C', str(args.checkout), 'rev-parse', 'HEAD'], text=True).strip(),
    'sources': {str(path.relative_to(args.checkout)): hashlib.sha256(path.read_bytes()).hexdigest() for path in files},
    'output': str(destination.relative_to(root)),
    'sha256': hashlib.sha256(destination.read_bytes()).hexdigest(),
    'changes': 'Merge seven WOFF2 subsets, encode as TTF for headless PNG, rename the derivative family, embed its complete OFL notice, fix timestamps.',
}
root.joinpath('third_party/excalidraw/font-provenance.json').write_text(json.dumps(provenance, indent=2) + '\n')
print(f'Bundled {destination.name}: {len(font.getBestCmap())} code points')
