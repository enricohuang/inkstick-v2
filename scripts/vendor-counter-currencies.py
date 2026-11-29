"""Generate portable current-tender currency identities from pinned Unicode CLDR."""
import argparse
import hashlib
import json
from pathlib import Path

PIN = '4d06be52b51bb2f75688d0abe55c52a66afed790'
ORIGIN = f'https://raw.githubusercontent.com/unicode-org/cldr-json/{PIN}/'
DATA = 'cldr-json/cldr-core/supplemental/currencyData.json'
DATA_SHA256 = 'ab007c5bb654a11601d6328f73a9b5b504334c556f3edb760020d6e2cc408472'
LICENSE_SHA256 = '220ba0e1c43b99530d2d5bdb892a99dca0989414f51ab695ecd90163eaa1ec3b'
AS_OF = '2026-10-15'
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = Path('src/counter-currencies.ts')
MANIFEST = Path('third_party/cldr/provenance.json')


def digest(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def current_tender(period: dict[str, str]) -> bool:
    return (period.get('_tender') != 'false'
            and period.get('_from', '0000') <= AS_OF
            and AS_OF < period.get('_to', '9999'))


def derive(source: bytes) -> dict[str, str]:
    regions = json.loads(source)['supplemental']['currencyData']['region']
    currencies = {}
    for territory, entries in sorted(regions.items()):
        eligible = (code for record in entries for code, period in record.items() if current_tender(period))
        currency = next(eligible, None)
        if currency is not None:
            currencies[territory] = currency
    return currencies


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='pinned CLDR currencyData.json')
    parser.add_argument('--check', action='store_true', help='verify the generated table and manifest')
    options = parser.parse_args()
    source = options.source.read_bytes()
    license_bytes = (ROOT / 'third_party/cldr/LICENSE.txt').read_bytes()
    if digest(source) != DATA_SHA256 or digest(license_bytes) != LICENSE_SHA256:
        parser.error('The CLDR data or license checksum differs from the pinned source.')
    currencies = derive(source)
    table = (
        '// Unicode CLDR 48.0.0 supplemental currency data, as of 2026-10-15.\n'
        '// Unicode License v3. See third_party/cldr/provenance.json and LICENSE.txt.\n'
        'export const counterTerritoryCurrencies: Readonly<Record<string, string>> = Object.freeze('
        + json.dumps(currencies, ensure_ascii=False, indent=2) + ');\n'
    ).encode()
    manifest = (json.dumps({
        'product': 'Unicode CLDR',
        'version': '48.0.0',
        'commit': PIN,
        'source': ORIGIN + DATA,
        'sourceSha256': DATA_SHA256,
        'license': 'Unicode-3.0',
        'licenseSource': ORIGIN + 'LICENSE',
        'licenseSha256': LICENSE_SHA256,
        'asOf': AS_OF,
        'regions': len(currencies),
        'output': OUTPUT.as_posix(),
        'outputSha256': digest(table),
        'selection': 'First current tender entry per explicit territory in source order.',
    }, indent=2) + '\n').encode()
    for path, content in [(OUTPUT, table), (MANIFEST, manifest)]:
        target = ROOT / path
        if options.check:
            if target.read_bytes() != content:
                parser.error(f'{path} differs from the pinned extraction.')
        else:
            target.write_bytes(content)
    print(f'{len(currencies)} territory currency entries')


if __name__ == '__main__':
    main()
