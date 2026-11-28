# Inline display text

```sh
node examples/rich-inline.mjs
```

`parseRichText` interprets simple Creole and legacy tags into text runs with
style objects. `richPlainText` extracts the printable caption. Use these
helpers on presentation strings.

```js
import { parseRichText, richPlainText } from '@inkstick/core';

parseRichText('**Parcel** <color:navy>confirmed</color>').runs;
richPlainText('Route <U+221E>');
```

The scanner recognizes `**bold**`, `//italic//`, `__underline__`,
`--strike--`, `~~wave~~` and `""monospace""`. The tilde escapes the
following marker character. Tags support decoration colors, foreground
and background, font and size, and subscript and superscript. An unknown
tag or an unpaired Creole marker stays literal. Open legacy tags may
span multiple lines. Unicode escapes decode decimal and hex spellings
that can be represented in XML 1.0.
[PlantUML Creole](https://plantuml.com/creole) · [XML 1.0 Fifth Edition §2.2](https://www.w3.org/TR/xml/#charsets)
