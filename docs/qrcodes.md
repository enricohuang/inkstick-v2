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
