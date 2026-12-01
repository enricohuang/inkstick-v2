# Attribution

Inkstick follows the OMG UML metamodel and uses its normative machine-readable
artifacts for metamodel reflection. The rendering and query source cites the
sections for each implemented rule, including Generalization (§§9.2.3.2 and
9.9.4.8), Profile Extension (§12.3.4), native Interaction facts (Chapter 17),
and temporal observations and intervals (Chapter 8).
See the [OMG UML 2.5.1 specification](https://www.omg.org/spec/UML/2.5.1/About-UML)
and the [metamodel artifact inventory](metamodel.md).

The edition-selected PackageMerge scalar rules also reference the
UML 2.2 Infrastructure Specification, §11.9.3 (formal/09-02-04).
[OMG UML 2.2 Infrastructure](https://www.omg.org/spec/UML/2.2/Infrastructure/PDF)

Image-map hit areas use SVG viewport, path and link geometry and the HTML
image-map processing model.
[W3C SVG 2](https://www.w3.org/TR/SVG2/) · [WHATWG HTML image maps](https://html.spec.whatwg.org/multipage/image-maps.html)

Static SVG resources use the SVG 2 viewport and embedded-image processing
rules. XML parsing and serialization use the pinned xmldom package.
[W3C SVG 2 §§2.2.6 and 2.3](https://www.w3.org/TR/SVG2/conform.html#secure-static-mode) · [SVG 2 §8.6](https://www.w3.org/TR/SVG2/coords.html#ViewBoxAttribute) · [xmldom notice](../THIRD_PARTY_NOTICES.md#static-svg-resources)

The sprite SDK follows PlantUML's public monochrome bitmap, packed
encoding, and display reference formats.
[PlantUML Sprites](https://plantuml.com/sprite) · [RFC 1951](https://www.rfc-editor.org/rfc/rfc1951)

The source decoder uses explicit character-set labels and UTF-16 byte order.
[WHATWG Encoding](https://encoding.spec.whatwg.org/) · [RFC 2781 §4.3](https://www.rfc-editor.org/rfc/rfc2781.html#section-4.3)

Compact source discovery includes factual skin parameter names from the
pinned PlantUML CLI vocabulary report.
[Runnable discovery guide](source-language.md) · [PlantUML 1.2026.8](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)

The Open Iconic catalog preserves Waybury's MIT-licensed SVG artwork.
[Open Iconic](https://github.com/iconic/open-iconic) · [Open Iconic notice](../THIRD_PARTY_NOTICES.md#open-iconic)

The emoji catalog uses Twemoji artwork and public gemoji name associations.
[Twemoji](https://github.com/jdecked/twemoji) · [gemoji](https://github.com/github/gemoji) · [Emoji notices](../THIRD_PARTY_NOTICES.md#twemoji-artwork-and-gemoji-metadata)

QR symbols use Project Nayuki's MIT-licensed Model 2 encoder.
[Nayuki QR Code generator library](https://www.nayuki.io/page/qr-code-generator-library) · [QR notice](../THIRD_PARTY_NOTICES.md#project-nayuki-qr-code-generator)

Formula vectors use MathJax 4.1.3 and its TeX font glyphs.
[MathJax](https://www.mathjax.org/) · [MathJax and font notices](../THIRD_PARTY_NOTICES.md#mathjax-and-asciimath)

Image snapshots read intrinsic dimensions from PNG, JPEG, and GIF and
preserve the original bytes. The SDK also admits byte arrays and data URLs.
[PNG Third Edition §11.2.1](https://www.w3.org/TR/png-3/#11IHDR) · [JPEG T.81 Annex B](https://www.w3.org/Graphics/JPEG/itu-t81.pdf) · [GIF89a §§17–18](https://www.w3.org/Graphics/GIF/spec-gif89a.txt) · [RFC 2397](https://www.rfc-editor.org/rfc/rfc2397)

EPS transport follows Adobe's single-page file format and PostScript path
and graphics-state rules.
[Adobe EPSF 3.0, Tech Note 5002](https://printtechnologies.org/standards/files/epsf_spec_v3_0.pdf) · [Adobe PostScript Language Reference, 3rd ed.](https://www.adobe.com/jp/print/postscript/pdfs/PLRM.pdf)

PDF export uses PDFKit and SVG-to-PDFKit for the document and the vector
scene. See the dependency pins and licenses in the third-party notices.
[PDFKit](https://github.com/foliojs/pdfkit) · [SVG-to-PDFKit](https://github.com/alafr/SVG-to-PDFKit)

Visio XML drawings follow the Visio 2003 DatadiagramML geometry and page model.
[Microsoft Visio 2003 SDK, Geom element](https://learn.microsoft.com/en-us/previous-versions/office/developer/office-2003/aa197729%28v%3Doffice.11%29) · [Microsoft ShapeSheet NURBS function](https://learn.microsoft.com/en-us/office/client-developer/visio/nurbs-function)

LaTeX drawing export follows the documented PlantUML modes and PGF path operations.
[PlantUML LaTeX support](https://plantuml.com/latex) · [PGF/TikZ Manual](https://ctan.org/pkg/pgf)

Literal color names come from the standard sRGB color table.
[CSS Color Level 4 §6.1](https://www.w3.org/TR/css-color-4/#named-colors)

Compact text accepts documented PlantUML spellings for a subset of diagram
notation. See the [PlantUML Class syntax](https://plantuml.com/class-diagram)
and [PlantUML Sequence syntax](https://plantuml.com/sequence-diagram).
Compact Deployment mixing and drawing XMI dialect selections also follow
their publicly documented forms.
[PlantUML Deployment syntax](https://plantuml.com/deployment-diagram) · [PlantUML XMI dialects](https://plantuml.com/xmi) · [PlantUML source encoding](source-codecs.md) · [SVG and PNG source carriers](source-metadata.md) · [PlantUML preprocessing](preprocessing.md)

Presentation boundary anchors draw compatible deployment routes in
versioned JSON. [Boundary anchor guide](boundary-ports.md)

Compact workflow syntax follows PlantUML's documented Activity conditions,
parallel and split branches, and connector circles.
[PlantUML Activity syntax](https://plantuml.com/activity-diagram-beta) · [Workflow examples](workflow-parallel-branches.md)

Source libraries follow the ZIP record layout and raw Deflate format.
[ZIP and JAR source libraries](archive-libraries.md) · [PKWARE ZIP APPNOTE 6.3.10](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT) · [RFC 1951 §3](https://www.rfc-editor.org/rfc/rfc1951.html#section-3)
Ordered data tables use the publicly documented JSON display notation and
preserve JSON scalar spellings. [PlantUML Object Diagram](https://plantuml.com/object-diagram) · [RFC 8259 §§4–7](https://www.rfc-editor.org/rfc/rfc8259.html#section-4)
Timing calendar coordinates and patterns follow the public Timing and Java
date-pattern documentation.
[PlantUML Timing](https://plantuml.com/timing-diagram#change-date-format) · [Java SE 21 SimpleDateFormat](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/SimpleDateFormat.html)

Sequence number formatting follows the documented pattern and symbol rules. Explicit
locales use the JavaScript runtime for display symbols. [ECMA-402 (2025), §16.3.6](https://tc39.es/ecma402/2025/#sec-intl.numberformat.prototype.formattoparts)
[PlantUML Sequence, Message sequence numbering](https://plantuml.com/sequence-diagram) · [Java SE 21 DecimalFormat](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/DecimalFormat.html) · [Sequence numbering guide](number-formats.md)

Territory currency defaults use Unicode CLDR 48.0.0.
[Currency data provenance](../third_party/cldr/provenance.json) · [Unicode License v3](../third_party/cldr/LICENSE.txt)
The [compact native text guide](native-text-grammar-v1.txt) describes
the separate native authoring entry point. Its
[source record](../schema/semantic/native-text-sources-v1.json) pins the
public syntax documentation used for that reader.

Passive constraint expression data follows selected abstract expression forms
from the [OMG OCL 2.3.1 specification](https://www.omg.org/spec/OCL/2.3.1/About-OCL).

The [inline display parser](rich-text.md) implements documented Creole
and legacy display syntax. [PlantUML Creole](https://plantuml.com/creole)

The [source theme presets](source-catalogs.md#use-a-built-in-theme)
follow public theme names and message helpers. Theme paints are bounded
observations from original diagrams rendered with PlantUML MIT 1.2026.8.
[PlantUML Themes](https://plantuml.com/theme)

The bundled source skins use original diagram observations from PlantUML
MIT 1.2026.8 for role colors, stroke widths, and typography.
[Named skins](skins.md) · [PlantUML Style Evolution](https://plantuml.com/style-evolution) · [PlantUML 1.2026.8](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)

Hyperlink markup follows the public PlantUML syntax. SVG browsing
contexts and link titles follow the outgoing-link rules in SVG 2 §16.2.
[PlantUML Using Hyperlinks](https://plantuml.com/link) · [SVG 2, Outgoing links](https://www.w3.org/TR/SVG2/linking.html#Links)

[Terminal cell measurement](terminal-text.md) uses Unicode 17.0.0
East Asian Width data under the Unicode License v3, with a Western policy for
ambiguous characters. [Pinned data and notice](../third_party/unicode/PROVENANCE.md)

[Braille PNG](braille-png.md) uses the dot positions from Unicode
16.0 §21.1.1. Its original caption fixtures were measured against PlantUML
MIT 1.2026.8 PNG output. [Unicode Braille Patterns](https://www.unicode.org/versions/Unicode16.0.0/core-spec/chapter-21/)

Preprocessing integer conversion uses Unicode 15.0.0 decimal digits.
[Pinned decimal data and notice](../third_party/unicode/DECIMAL-DIGITS.md)

The default renderer uses Kalam by Indian Type Foundry. See the full
[third-party notices](../THIRD_PARTY_NOTICES.md) for sources and licenses.

Monospaced inline spans use [Inkstick Mono](../third_party/mono-font-provenance.json),
an IBM Plex Mono derivative distributed with its [SIL license](../assets/fonts/Mono-OFL.txt).

[Chinese, Japanese, and Korean captions](cjk-text.md) use the
[Inkstick CJK subsets](cjk-font-assets.md) derived from Xiaolai SC
and distributed with its [SIL license](../third_party/xiaolai/LICENSE).
Use [the static font snapshot SDK](font-snapshots.md) to capture
local font files with their legal notices.

The Excalidraw renderer uses attributed drawing and metric adaptations and an
Excalifont derivative under its own [font license](../assets/fonts/Excalifont-OFL.txt).
Frame outlines and Sequence divider rails in that style use selected Open Color shades.
[Palette sources and notices](../THIRD_PARTY_NOTICES.md#excalidraw-drawing-and-excalifont)

Editable scenes follow Excalidraw's public version 2 file format and the
pinned editor element types. [Scene provenance](../third_party/excalidraw/scene-provenance.json)

The [bundled Graphviz runtime](graph-layout-options.md#inspect-the-bundled-graphviz-runtime)
uses the pinned Viz.js WebAssembly distribution. [Dependency licenses and source](../THIRD_PARTY_NOTICES.md#bundled-graphviz)

Native XML interchange follows the OMG XMI 2.5 PTC mapping, ptc/2014-09-21.
The resource guide includes a two-document model you can export and import.
[Native XMI example](semantic-resources.md#native-xmi-interchange)
