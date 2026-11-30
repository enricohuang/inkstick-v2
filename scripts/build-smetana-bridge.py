#!/usr/bin/env python3
"""Build the owned measured-layout bridge with the pinned local PlantUML MIT JAR."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import zipfile

root = Path(__file__).resolve().parents[1]
sources = sorted((root / 'src/native/smetana').glob('*.java'))
runtime = Path(sys.argv[1]).resolve(strict=True)
hash_file = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
pin = {
    'version': 'PlantUML MIT 1.2026.8',
    'sha256': '3629c9cd017c7f73e6450396eea0040216c7e1eef8473ce33cc1aad469dab2f9',
    'source': 'https://github.com/plantuml/plantuml/releases/tag/v1.2026.8',
}
if hash_file(runtime) != pin['sha256']:
    raise SystemExit('Use the pinned PlantUML MIT runtime named in the bridge provenance.')
artifact = root / 'assets/inkstick-smetana-bridge.jar'
with TemporaryDirectory(prefix='inkstick-smetana-') as classes_path:
    classes = Path(classes_path)
    subprocess.run(['java', 'com.sun.tools.javac.Main', '-source', '11', '-target', '11', '-g:none',
                    '-Xlint:-options', '-cp', str(runtime), '-d', str(classes), *map(str, sources)], check=True)
    entries = {'META-INF/MANIFEST.MF': b'Manifest-Version: 1.0\r\nMain-Class: inkstick.smetana.InkstickSmetanaLauncher\r\n\r\n'}
    entries.update({item.relative_to(classes).as_posix(): item.read_bytes() for item in classes.rglob('*.class')})
    with zipfile.ZipFile(artifact, 'w') as archive:
        for filename in sorted(entries):
            info = zipfile.ZipInfo(filename, (1980, 1, 1, 0, 0, 0))
            info.external_attr = 0o100644 << 16
            archive.writestr(info, entries[filename], compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
metadata = {'version': 1, 'ownership': 'Inkstick original adapter; no upstream classes or implementation bundled',
            'javaRelease': 11, 'sources': {file.relative_to(root).as_posix(): hash_file(file) for file in sources},
            'artifact': artifact.relative_to(root).as_posix(), 'sha256': hash_file(artifact), 'testedRuntime': pin,
            'entries': sorted(entries)}
artifact.with_suffix('.json').write_text(json.dumps(metadata, indent=2) + '\n')
print(metadata['sha256'])
