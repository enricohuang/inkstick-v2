# Reproduce the Inkstick CJK font subsets

Inkstick CJK derives from Xiaolai SC. The generator groups the pinned
font's complete character map into 256-codepoint blocks. It copies
combining marks into each subset so a mark can stay with its base
glyph. Each subset has its own renamed family and PostScript name.

With FontTools 4.62.1 installed, download the pinned Xiaolai binary and
generate the subsets in a local directory.

```sh
python3 scripts/vendor-cjk-font.py /path/to/Xiaolai-Regular.ttf --output output/cjk-fonts
cmp output/cjk-fonts/manifest.json assets/fonts/cjk/manifest.json
```

The manifest lists each subset's character map, byte length and hash.
The asset tests verify all 337 files and the separately supplied
license. The [provenance record](../third_party/xiaolai/provenance.json)
contains the source binary and license hashes.

[Pinned Xiaolai SC font in Excalidraw](https://github.com/excalidraw/excalidraw/blob/ed10ac7dca7e40f3f4a31269b4bfba980d0db41e/scripts/woff2/assets/Xiaolai-Regular.ttf)
[FontTools subset documentation](https://fonttools.readthedocs.io/en/latest/subset/)
