# Preprocessing scalar functions

## Strings

`%string(value)` returns display text, including the original spelling
of a JSON number. `%upper(text)` and `%lower(text)` map letter case.
`%strlen(text)` measures UTF-16 code units, so a supplementary
character such as 🧭 uses two positions.

`%strpos(text, search)` returns the first zero-based position or `-1`
when the search is absent. `%substr(text, start[, length])` uses the same
positions. A positive length can extend past the final character. Starting
at or past the end yields empty text. A negative start or a negative length
within the available span produces a located diagnostic. Use `%intval`
when an index or length comes from a string or JSON number.
[PlantUML Preprocessing](https://plantuml.com/preprocessing) · [Java SE 21 String](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html)

The [locker handoff](../examples/preprocess-string-labels.ink) parses a
zone prefix and derives message captions from a shared identifier.

```sh
npm run examples -- preprocess-string-labels
node dist/cli.js preprocess examples/preprocess-string-labels.ink
```

## Integers and characters

`%mod(dividend, divisor)` returns the signed remainder. A zero divisor
produces a diagnostic. `%dec2hex(value)` returns the lowercase unsigned
32-bit hexadecimal spelling. `%hex2dec(text)` accepts an optional ASCII
sign, BMP decimal digits, and ASCII or fullwidth A–F. It returns zero for
invalid or out-of-range input.

`%chr(codePoint)` returns one Unicode code point and uses NUL outside
the supported range. `%ord(text)` reads the first code point and returns
zero for empty text. Give `%mod`, `%dec2hex`, and `%chr` authored integers
or convert explicit JSON and string data with `%intval`. Other value
types use zero. Canonical text can retain NUL even where SVG's visible
text projection leaves it out.
[PlantUML Preprocessing](https://plantuml.com/preprocessing) · [Java SE 21 Character](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Character.html#digit(char,int)) · [XML 1.0 §2.2](https://www.w3.org/TR/xml/#charsets)

The [device acknowledgement](../examples/preprocess-device-code.ink)
derives a group and its code from the authored hexadecimal bank number.

```sh
npm run examples -- preprocess-device-code
```
