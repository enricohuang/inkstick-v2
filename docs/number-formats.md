# Sequence numbering

Start at one with `autonumber`. Use `autonumber 15 2` to start at fifteen
and advance by two. An initial bare `autonumber` or `autonumber off`
sets the diagram's `numbering` boolean. Later controls are ordered events.
A pause keeps the pending count. Resume can replace the step or the format.

```text
autonumber 15 2 "[000]"
Desk -> Review : Open the transfer
autonumber stop
Review --> Desk : Request a correction
autonumber resume 3 "(000)"
Desk -> Review : Confirm the correction
```

Run the [compact numbering example](../examples/sequence-autonumber.ink)
or the [quoted format example](../examples/sequence-autonumber-formats.ink)
with `npm run examples -- sequence-autonumber` or
`npm run examples -- sequence-autonumber-formats`.

## Fields and decimal patterns

A start such as `2.4:8` retains its separators. Each numbered message
advances the last field. `autonumber inc A` increments the first field and
resets each field to its right to one. `autonumber inc B` acts on the second
field. JSON and the builder accept a zero-based field index.

| Pattern | Count | Display |
| --- | ---: | --- |
| `[000]` | 7 | `[007]` |
| `#,##0.00` | 1234567 | `1,234,567.00` |
| `'Box #'000` | 7 | `Box #007` |
| `0.0E00` | 12345 | `1.2E04` |
| `##0.000E0` | 12000006 | `12.00E6` |
| `0%` | 7 | `700%` |

The pattern uses ASCII digit markers and single-quoted literals. Compact
source encloses the full pattern in double quotes and accepts JSON escapes.
Scientific and engineering formats round halfway ties to an even digit.
Locale settings select display symbols after exact arithmetic.

[Java SE 21 DecimalFormat, Patterns and Scientific Notation](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/DecimalFormat.html)
· [PlantUML Sequence, Message sequence numbering](https://plantuml.com/sequence-diagram)

## Counter text

`%autonumber%` inserts the visible count into messages and notes. A note
or paused message uses the most recent displayed count. The value is
empty before the first numbered message. Compact `return` captions and
messages with `numberInterpolation: false` retain their authored text.

A rich prefix can use `<b>[000]` or other supported Creole tags. Prefix
formatting closes before the message starts. For a placeholder, exact
lowercase `<b>` and `</b>` tags are removed. Other markup follows the caption's
formatting scope. `numberingText: "all-events"` also enables expansion in
event headings, reference captions and operand guards.

[Rich counters](../examples/sequence-autonumber-rich.ink)
· [Caption placeholders](../examples/sequence-autonumber-captions.ink)
· [Event captions](../examples/sequence-numbered-event-captions.json)

## Locale and SDK

JSON or builder options accept `numberingFormat: { locale: "de-DE", currency: "EUR" }`.
`¤` displays the symbol and `¤¤` displays the currency code. The explicit
currency takes precedence over the locale's Unicode `cu` extension and
the locale territory's current tender in the pinned CLDR table.

```sh
node dist/cli.js render examples/sequence-numbering-territory.ink --locale de-DE -o output/receipt.svg
node examples/sequence-numbering-sdk.mjs
```

`parseSequenceText(source, { runtime: { locale: "de-DE" } })` returns a validated
Sequence model. The ordinary `parseText` entry point accepts all supported
diagram types.

[SDK example](../examples/sequence-numbering-sdk.mjs)
· [CLDR currency data and license](../third_party/cldr/provenance.json)
· [ECMA-402 (2025), §16.3.6](https://tc39.es/ecma402/2025/#sec-intl.numberformat.prototype.formattoparts)
