"""Regenerate the pinned QR encoder and its MIT notice from public upstream files."""

from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path

parser = ArgumentParser()
parser.add_argument('source', type=Path)
parser.add_argument('--check', action='store_true')
options = parser.parse_args()

root = Path(__file__).resolve().parents[1]
provenance = json.loads((root / 'third_party/qrcodegen/provenance.json').read_text())


def verify(data, key):
    if sha256(data).hexdigest() != provenance[key]:
        raise ValueError(f'File does not match pinned SHA-256 for {key}')
    return data


source = verify((options.source / 'qrcodegen.ts').read_bytes(), 'originalSha256')
readme = verify((options.source / 'Readme.markdown').read_bytes(), 'readmeSha256')
license_start = readme.index('Copyright © 2026 Project Nayuki.'.encode())
license_text = verify(readme[license_start:], 'licenseSha256')
prefix = b'// @ts-nocheck\n// Pinned MIT vendor source; TypeScript noUncheckedIndexedAccess is a caller-only policy.\n'
encoder = verify(prefix + source + b'\nexport { qrcodegen };\n', 'adaptedSha256')

for path, data in [('src/vendor/qrcodegen.ts', encoder), ('third_party/qrcodegen/LICENSE', license_text)]:
    destination = root / path
    if options.check:
        if destination.read_bytes() != data:
            raise ValueError(f'{path} differs from the pinned upstream data')
    else:
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(data)
    print(f'{path} {sha256(data).hexdigest()}')
