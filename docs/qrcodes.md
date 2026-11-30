# Encode QR symbols

Use `compileQrCode(payload)` to make a black and white Model 2 symbol.
The returned object provides the square SVG and the original binary
module rows. The payload is treated as data, including URLs.

```sh
node examples/qr-code-symbol.mjs 'Parcel 42 · 東京' > parcel-qr.svg
```

A version 1 symbol has 21 modules per side plus a four-module quiet
zone on each edge. `qrCodeFootprint({ source, scale })` reports the
display square including the quiet zone. At scale 3, version 1 is
87 logical pixels wide. The encoder selects the smallest fitting
version at error correction level L. Non-ASCII text uses UTF-8
with an explicit Extended Channel Interpretation.

`QrCodeError` reports empty, invalid or oversized input. The numeric
capacity is 7,089 digits, alphanumeric capacity is 4,296 characters,
and byte-mode capacity is at most 2,953 bytes. UTF-8 signaling takes
some byte capacity. A displayed side can be at most 8,192 logical pixels.

[Runnable symbol example](../examples/qr-code-symbol.mjs) · [ISO/IEC 18004:2024](https://www.iso.org/standard/83389.html) · [DENSO WAVE quiet zone guidance](https://www.qrcode.com/en/howto/code.html) · [Encoder attribution](../THIRD_PARTY_NOTICES.md#project-nayuki-qr-code-generator)

## Show a QR symbol in a caption

Use `<qrcode:PARCEL-42>` in a compact caption, or set `textFormat:
"creole"` and use the same text in canonical JSON. The caption keeps its
original spelling in the model. The drawing places a square with black
modules and a white quiet zone. Font size, script and color leave those
modules unchanged.

```sh
npm run examples -- qr-code-caption
```

Both `<qrcode:PAYLOAD>` and `<qrcode PAYLOAD>` are accepted. Use
`<qrcode:PAYLOAD{scale=2}>` to change the default module scale of 3,
including positive decimals. The scanner consumes leading horizontal
space and preserves trailing spaces. A colon followed by only spaces keeps
one space as a payload. Signed scales, uppercase envelopes and unknown
modifiers stay literal. A zero, malformed decimal or oversized footprint
reports its opening token.

Keep the envelope on one display line. In an explicit caption link such
as `[[https://example.org <qrcode:PARCEL-42>]]`, the QR symbol shares the
link. The payload by itself remains data.

[Runnable caption example](../examples/qr-code-caption.ink) · [PlantUML 1.2026.8](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8) · [PlantUML hyperlinks](https://plantuml.com/link)

Parentheses and `=` inside a QR tag remain payload in Class members.
An assignment following the tag still supplies the member value.
Terminal formats show the payload as `[QR: PAYLOAD]`.

```sh
npm run examples -- qr-code-member
inkstick render examples/qr-code-member.ink --format utxt -o dispatch.utxt
```

[Runnable Class member example](../examples/qr-code-member.ink) · [Terminal formats](terminal-text.md)

A Class or participant caption can enclose a QR payload that contains
double quotes. The caption delimiter stays outside the tag. For example,
`participant "Scan <qrcode:"parcel"=42>" as Portal` keeps `Portal` as
the participant ID and encodes `"parcel"=42` as data.

```sh
npm run examples -- qr-code-quoted-caption
inkstick render examples/qr-code-caption.ink -o dispatch.pdf
inkstick render examples/qr-code-caption.ink -o dispatch.excalidraw
```

The measured symbol carries through PDF, EPS, LaTeX, Visio XML and
Excalidraw scene exports. Use the default scale for a review image.
Small fractional symbols can be harder for scanners to detect.

[Runnable quoted caption](../examples/qr-code-quoted-caption.ink) · [Print exports](pdf-export.md) · [Excalidraw scenes](excalidraw-scenes.md)
