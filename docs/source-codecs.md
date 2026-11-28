# PlantUML source transport

Encode diagram text for transport and recover the exact UTF-8 text, including
its byte-order mark and line endings. The codec can carry text before
validation or rendering. It evaluates no directives.

| Encoding | Encode prefix | Compression |
| --- | --- | --- |
| `deflate` (default) | None | Raw Deflate |
| `zlib` | `~1` | Zlib-wrapped Deflate |
| `hex` | `~h` | None |

The decoder also reads `~0` raw Deflate and historical unprefixed zlib tokens.
The SDK bounds the source and decompressed content to 8,000,000 bytes and rejects
invalid UTF-8. Catch `ImageMetadataError` to distinguish malformed input, an
unsupported encoding and a size limit.

```js
import { decodePlantUmlSource, encodePlantUmlSource } from '@inkstick/core';

const token = encodePlantUmlSource('Clerk -> Locker: Scan ticket', 'zlib');
const source = decodePlantUmlSource(token);
```

```sh
npm run build
node examples/source-codec.mjs zlib
```

The framing follows the public PlantUML text format and historical marker.
Node supplies the compression layers described in the RFCs.
[PlantUML Text Encoding](https://plantuml.com/text-encoding) ·
[PlantUML legacy marker](https://www.plantuml.com/plantuml/uml/ENCODED_STRING) ·
[RFC 1950 §2.2](https://www.rfc-editor.org/rfc/rfc1950#section-2.2) ·
[RFC 1951 §3.2](https://www.rfc-editor.org/rfc/rfc1951#section-3.2)
