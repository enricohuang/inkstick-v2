# Third-party notices

## OMG UML

Generalization endpoint roles and notation follow the [OMG UML 2.5.1
specification](https://www.omg.org/spec/UML/2.5.1/About-UML), formal/17-12-05.
The relevant PDF sections are §9.2.3.2, §9.2.4.2, and §9.9.4.8. Sequence message endpoints and
heads follow §17.4.3.5 and §17.4.4.1.

## OMG OCL

The passive expression tree represents selected forms from the [OMG OCL 2.3.1
specification](https://www.omg.org/spec/OCL/2.3.1/About-OCL), formal/12-01-01,
§9.4. The specification and normative source artifacts retain their own terms.

## Kalam

Kalam Regular is copyright © 2014 Indian Type Foundry. It is used for
measurement and embedded in standalone SVG. Its full SIL Open Font License 1.1
and copyright notice accompany the [bundled font](assets/fonts/OFL.txt).

## Drawing dependencies

ELK provides the layered layout engine, fontkit supplies font metrics, and
Rough.js generates sketch strokes. The npm lockfile records the versions and
integrity of these unmodified dependencies.

## PlantUML syntax

The Class compiler independently implements declarations and plain relationship
spelling from the public [PlantUML Class diagram guide](https://plantuml.com/class-diagram),
especially the Declarative element and Relations between classes sections.
Its fixtures and parser are original.

The Sequence compiler independently implements a subset of basic arrows
and participant declarations described in the public
[PlantUML Sequence guide](https://plantuml.com/sequence-diagram).

## Rasterization

The unmodified [resvg-js](https://github.com/thx/resvg-js) package supplies SVG
rasterization. The lockfile pins it and its platform-specific binary packages.

## PDF export

[PDFKit](https://github.com/foliojs/pdfkit) 0.20.2 supplies the PDF writer.
[SVG-to-PDFKit](https://github.com/alafr/SVG-to-PDFKit) 0.1.8 transfers
SVG geometry to its vector and text operators. Both are MIT-licensed npm
dependencies with exact versions and archive integrity in the lockfile.
[PDFKit license](third_party/pdfkit/LICENSE) · [SVG-to-PDFKit license](third_party/svg-to-pdfkit/LICENSE)

## Excalidraw drawing and Excalifont

Excalidraw drawing adaptation copyright © 2020 Excalidraw, available under the
[MIT License](third_party/excalidraw/LICENSE). The stroke and baseline code
adapts `packages/element/src/shape.ts` and
`packages/common/src/font-metadata.ts` at
[revision ed10ac7dca7e40f3f4a31269b4bfba980d0db41e](https://github.com/excalidraw/excalidraw/tree/ed10ac7dca7e40f3f4a31269b4bfba980d0db41e).
The adapter takes measured primitives and leaves UML endpoints to the diagram
renderer.

Editable scene export follows the public Excalidraw v2 file format and
the MIT element, serialization, and constant references at the same
revision. The separate optional reader stays outside the package.
[Excalidraw file format](https://plus.excalidraw.com/docs/sdk/codebase/json-schema) ·
[Scene provenance](third_party/excalidraw/scene-provenance.json)

Frame outlines in the Excalidraw style use selected Open Color shades from
`COLOR_PALETTE` in `packages/common/src/colors.ts` at the same revision.
Sequence divider rails use gray 600 from the pinned Open Color palette.
Open Color copyright © 2016 heeyeun. Its MIT text and exact sources are
included with the selected shades.
[Open Color license](third_party/open-color/LICENSE) · [Palette provenance](third_party/open-color/provenance.json)

Excalifont copyright © 2024 Excalidraw. Original designers are Your Own Font
Foundry (Virgil) and Ján Filípek / DizajnDesign (Excalifont modifications).
Inkstick Excalifont merges the original WOFF2 subsets as a TTF for headless
rendering. Its [SIL Open Font License 1.1](assets/fonts/Excalifont-OFL.txt) is
also embedded in the font. The [font provenance](third_party/excalidraw/font-provenance.json)
pins the source subset digests and derivative digest. Reproduction uses
Python FontTools and Brotli and the pinned upstream checkout.

```sh
python3 scripts/vendor-excalidraw-font.py /path/to/excalidraw
```

## OMG metamodel metadata

Bundled factual records come from the pinned normative [UML 2.3](https://www.omg.org/spec/UML/2.3/About-UML),
[UML 2.4](https://www.omg.org/spec/UML/2.4/About-UML), [UML 2.5](https://www.omg.org/spec/UML/2.5/About-UML),
and [UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/About-UML) machine-readable
artifacts. Each release snapshot records its source URLs and SHA-256. The
UML 2.3 CMOF encoding uses the multiplicity and lexical default rules in OMG
[MOF 2.0](https://www.omg.org/spec/MOF/2.0/PDF), formal/06-01-01, §§12.2 and
14.2. Reflection in this API covers source facts. Constraint bodies are
represented by hashes, and normative specification documents remain at OMG.

Class member parsing independently implements forms in the public
[PlantUML Class guide](https://plantuml.com/class-diagram), including “Adding
methods” and “Static and abstract”.

The Object frontend independently implements the basic instance, field and
relationship spellings in the [PlantUML Object guide](https://plantuml.com/object-diagram).

Compact package scopes independently follow public [PlantUML Class
syntax](https://plantuml.com/class-diagram) for package declarations and nested
members.

The compact Component reader independently implements bracket aliases,
component scopes, shaft forms, `ComponentStyle` and the `()` interface
declaration from the public
[PlantUML Component guide](https://plantuml.com/component-diagram).
The compact Deployment reader implements `node` and `artifact` declarations
from the public [PlantUML Deployment guide](https://plantuml.com/deployment-diagram).
The compact Use Case reader implements actor and use case declarations and
subject scoping from the public [PlantUML Use Case guide](https://plantuml.com/use-case-diagram).
Compact workflow actions and arrow captions follow the public
[PlantUML Activity guide](https://plantuml.com/activity-diagram-beta).
The State reader implements symbolic boundary endpoints and compound states
from the public [PlantUML State guide](https://plantuml.com/state-diagram).

## Static SVG resources

Validation uses the SVG 2 secure static processing rules for standalone
resources and its viewport model. The unmodified MIT-licensed
`@xmldom/xmldom` 0.9.12 parses and serializes the XML.
[W3C SVG 2 §§2.2.6 and 2.3](https://www.w3.org/TR/SVG2/conform.html#secure-static-mode) · [xmldom license](third_party/xmldom/LICENSE) · [package provenance](third_party/xmldom/provenance.json)

## Open Iconic

Open Iconic artwork is copyright © 2014 Waybury and licensed under the
MIT License. The catalog groups the original SVG artwork by its public
name. The provenance records the upstream commit, original file hashes,
and the catalog transform.
[Open Iconic](https://github.com/iconic/open-iconic) · [Icon license](third_party/open-iconic/LICENSE) · [Pinned provenance](third_party/open-iconic/provenance.json)

## Twemoji artwork and gemoji metadata

Twemoji SVG artwork is by Twitter, Inc. and contributors, with the
upstream project maintained by Jason Sofonia and Justine De Caires.
The 1,174 original SVGs in the catalog are distributed under Creative
Commons Attribution 4.0 International. Both original upstream notices
are included alongside pinned artwork hashes.
[Twemoji](https://github.com/jdecked/twemoji) · [Artwork license](third_party/twemoji/LICENSE-GRAPHICS) · [Upstream MIT notice](third_party/twemoji/LICENSE) · [Artwork provenance](third_party/twemoji/provenance.json)

The public emoji names and Unicode associations from gemoji are copyright
© 2019 GitHub, Inc. under the MIT License. Observed output from the
PlantUML `emoji` catalog command determines the supported name set.
[gemoji](https://github.com/github/gemoji) · [Metadata license](third_party/gemoji/LICENSE) · [Metadata provenance](third_party/gemoji/provenance.json) · [PlantUML Creole, Emoji](https://plantuml.com/creole)

Emoji tinting uses the unmodified HSLuv JavaScript 1.0.2 runtime under
the MIT License. The pinned integrity and runtime file hashes are
recorded with the original license.
[HSLuv](https://www.hsluv.org/) · [HSLuv license](third_party/hsluv/LICENSE) · [Runtime provenance](third_party/hsluv/provenance.json)

## Native XML interchange

The native XMI codec follows the OMG XMI 2.5 PTC mapping document
ptc/2014-09-21, §§7.3–7.10. The exact publication identity and SHA-256 are
recorded in the [XMI profile constants](src/semantic/xmi-types.ts).
[OMG XMI 2.5 PTC mapping](https://www.omg.org/spec/XMI/2.5/Beta1/PDF)

XML parsing uses the MIT-licensed `@xmldom/xmldom` 0.9.12 dependency.
[xmldom 0.9.12 license](third_party/xmldom/LICENSE)

The Eclipse UML2 adapter follows the public wire behavior of
`XMI2UMLResource.Factory.INSTANCE` in Eclipse UML2 `5.6.0.v20260216-0916`.
Eclipse UML2 and EMF are external tools distributed under their own licenses.
[Eclipse UML2 5.6.0 release and downloads](https://download.eclipse.org/modeling/mdt/uml2/builds/release/5.6.0/)

The UML Diagram Interchange catalog contains source facts from UML 2.5.1
Annex B and the DD 1.1 DI and DC models. Its snapshot records each exact
machine-readable source and its digest.
[OMG UMLDI XMI](https://www.omg.org/spec/UML/20161101/UMLDI.xmi),
[OMG DD DI XMI](https://www.omg.org/spec/DD/20131001/DI.xmi), and
[OMG DD DC XMI](https://www.omg.org/spec/DD/20131001/DC.xmi).

The unmerged UML 2.2 catalog contains projected declaration facts and
hashes from the seven dated OMG CMOF artifacts ptc/08-05-06 through
ptc/08-05-12. The catalog records the exact delivery URL and logical
document URI for each artifact. The controlling specifications are
formal/09-02-04 and formal/09-02-02.
[OMG UML 2.2 normative artifacts](https://www.omg.org/spec/UML/2.2/)

## OMG fUML 1.4

Literal evaluation follows the fUML 1.4 specification, formal/18-12-01,
§§8.3.2 and 8.4.2. [Normative PDF](https://www.omg.org/spec/FUML/1.4/PDF)

The bundled source trace records factual method IDs, XML paths and body
hashes from the Semantics model, ptc/18-05-04. The trace records both
the original hash and the hash of a local transport repair that escapes
one ampersand. The package includes these hashes and independently written
TypeScript for the supported literal subset.
[Normative Semantics model](https://www.omg.org/spec/FUML/20180501/fUML_Semantics.xmi)

## Unicode East Asian Width

Terminal cell measurement includes Wide and Fullwidth property ranges from
the Unicode 17.0.0 Character Database. The original data, full license and
extraction instructions are recorded in the
[Unicode data provenance](third_party/unicode/PROVENANCE.md).

The `atxt` and `utxt` format names follow the public
[PlantUML ASCII Art guide](https://plantuml.com/ascii-art). Cell rendering
uses Inkstick's own drawing implementation.

## Unicode decimal digits

Preprocessing integer conversion uses the Basic Multilingual Plane
decimal digit blocks from the Unicode 15.0.0 Character Database. The
source data and extraction are recorded with the complete notice.
[Pinned decimal data](third_party/unicode/DECIMAL-DIGITS.md) · [Unicode License v3](third_party/unicode/LICENSE.txt)

## Inkstick Mono

The bundled Inkstick Mono is derived from IBM Plex Mono Regular. Copyright
© 2017 IBM Corp. with Reserved Font Name “Plex”. The original
[SIL Open Font License 1.1](assets/fonts/Mono-OFL.txt) is embedded in the
renamed face and distributed alongside it. Glyph outlines and metrics match
the pinned upstream file. See the
[font and license source hashes](third_party/mono-font-provenance.json).

To regenerate the face, download the two pinned files as
`IBMPlexMono-Regular.ttf` and `OFL.txt` into a local directory. Run
`python3 scripts/vendor-mono-font.py /path/to/font-sources` with FontTools
installed.

## Xiaolai SC and Inkstick CJK

Inkstick CJK is a set of renamed Xiaolai SC font subsets. The original
font is by LXGW and includes work by Nozomi Seto. The font assets carry
the source legal records and ship with their full
[SIL Open Font License 1.1](third_party/xiaolai/LICENSE).

The source snapshot is `scripts/woff2/assets/Xiaolai-Regular.ttf` at
Excalidraw commit `ed10ac7dca7e40f3f4a31269b4bfba980d0db41e`. Glyphs,
character advances and shaping records come from that font. The
[asset guide](docs/cjk-font-assets.md) and [pinned provenance](third_party/xiaolai/provenance.json)
record how to reproduce the complete set with FontTools 4.62.1.

[Xiaolai upstream project](https://github.com/lxgw/kose-font) · [Pinned source file](https://github.com/excalidraw/excalidraw/blob/ed10ac7dca7e40f3f4a31269b4bfba980d0db41e/scripts/woff2/assets/Xiaolai-Regular.ttf)


## Unicode CLDR currency identities

Sequence numbering uses a table derived from Unicode CLDR 48.0.0
supplemental currency data, copyright © 2015–2024 Unicode, Inc. The table
records the first current tender for each territory on October 15, 2026.
[Unicode License v3](third_party/cldr/LICENSE.txt) · [Pinned extraction provenance](third_party/cldr/provenance.json)

To reproduce the table, pass the pinned `currencyData.json` to
`python3 scripts/vendor-counter-currencies.py CURRENCY_DATA_JSON`.
The generator verifies the input and license checksums. Add `--check`
to compare the table and receipt without writing them.

## Project Nayuki QR Code generator

The TypeScript encoder comes from Project Nayuki's QR Code generator
library at commit `3c6d0b3cefb4e049dc337e82237c9644399716a8`. The
original source bytes and header are preserved between a TypeScript
index-check policy comment and the ES module export. The complete
MIT license travels with the encoder.

To reproduce it in a source checkout, download `qrcodegen.ts` and
`Readme.markdown` from the pinned links. Run
`python3 scripts/vendor-qrcodegen.py /path/to/pinned/files`, with
`--check` to compare the existing copies.

[Project Nayuki](https://www.nayuki.io/page/qr-code-generator-library) · [MIT license](third_party/qrcodegen/LICENSE) · [Pinned source and checksums](third_party/qrcodegen/provenance.json)

## MathJax and AsciiMath

`@mathjax/src` and `@mathjax/mathjax-tex-font` use MathJax 4.1.3 code
and glyph data. The MathJax code is Apache-2.0 and the embedded
ASCIIMathML.js implementation retains its MIT notice. The outline font
glyph data is separately licensed under the SIL Open Font License 1.1.

[MathJax](https://www.mathjax.org/) · [Engine license](third_party/mathjax/LICENSE) · [ASCIIMathML.js notice](third_party/mathjax/ASCIIMath-LICENSE) · [Font package license](third_party/mathjax-tex-font/LICENSE) · [Open Font License](third_party/mathjax-tex-font/OFL.txt)

[Engine provenance](third_party/mathjax/provenance.json) · [Font provenance](third_party/mathjax-tex-font/provenance.json)

## Bundled Graphviz

[Viz.js 3.31.0](https://github.com/mdaines/viz-js/tree/c8ce050d28eb0dc1ed1629ea32ab7f3dc117db0f)
is an unmodified MIT-licensed dependency by Michael Daines. Its WebAssembly
build contains [Graphviz 16.1.0](https://gitlab.com/graphviz/graphviz/-/tree/16.1.0)
under EPL-2.0 and [Expat 2.8.5](https://github.com/libexpat/libexpat/tree/R_2_8_5)
under MIT. The dependencies retain their respective terms.

[Viz.js license](third_party/viz-js/LICENSE) ·
[Graphviz license](third_party/viz-js/Graphviz-COPYING) ·
[Expat license](third_party/viz-js/Expat-COPYING) ·
[Pinned build and corresponding source](third_party/viz-js/provenance.json)

## Optional external Smetana runtime

[Smetana](https://plantuml.com/smetana02) is PlantUML's Java port of
Graphviz layout. The Java bridge and its sources in this package are
original Inkstick code. They pass numeric measured boxes to a local
runtime supplied by the caller. The bridge has been checked with
[PlantUML MIT 1.2026.8](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8).
Its runtime, implementation, and third-party libraries are supplied
separately and retain their own terms and notices.

[Bridge provenance](assets/inkstick-smetana-bridge.json) · [Java bridge source](src/native/smetana/InkstickSmetanaBridge.java)
