# Capture a static font

The SDK can capture a local TrueType or OpenType CFF face as JSON. The
snapshot retains the original bytes and records the requested weight and
italic flag. `fontFace` infers those descriptors from the file header
unless you supply them. `fontFamily` groups different weight and italic
pairs under an authored family name.

```sh
npm run build
mkdir -p output
node examples/font-snapshots.mjs > output/review-fonts.json
```

The example uses Kalam and supplies its full license. For your own fonts,
read the original `.ttf` or `.otf` bytes with Node's `readFile` and include
the license distributed with the file. If omitted, `fontFamily` collects
embedded copyright and license records. You can also supply a `source`
string with the distribution details.

`FontsSchema` checks family names and face descriptors. Family names are
unique regardless of case. `diagram` and `mono` are reserved. You can
capture up to 64 named families and 18 faces per family, with up to
16 million decoded bytes per face and 64 million bytes in the registry.
Use static instances of variable fonts and extract individual faces
from collections before capture.

The snapshot APIs are `fontFace`, `fontFamily`, `FontFaceSchema`,
`FontFamilySchema`, and `FontsSchema`.

[OpenType 1.9.1 font file format](https://learn.microsoft.com/en-us/typography/opentype/spec/otff)

[OpenType 1.9.1 naming table and copyright records](https://learn.microsoft.com/en-us/typography/opentype/spec/name)
