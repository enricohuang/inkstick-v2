# Preprocessing string functions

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
