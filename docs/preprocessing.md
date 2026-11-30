# Prepare source from supplied modules

Use `preprocessText` or `preprocessTextAsync` to resolve passive source
fragments before compiling them. Pass a resolver explicitly. The in-memory
resolver snapshots module text and resolves relative names against the
including source ID. Expanded lines retain their physical locations and
the chain of include sites.

```sh
npm run build
node examples/preprocess-include.mjs
```

The SDK recognizes `!include`, `!includeurl`, `!include_once` and
`!include_many`. With the documented policy, `!include_once` conflicts with
a previous inclusion of the same module, and `!include_many` allows
repetition. Use `includeBehavior: 'plantuml-1.2026.8'` to request the
captured repeat behavior, which reports a compatibility warning.
Relative targets may resolve to a supplied URL-named module. Both the
preprocessor and the in-memory resolver operate on the supplied text.

Input, output, recursion depth and work budgets bound an expansion.
The failure result contains a diagnostic at the original source location
and the completed part of the expansion when available.
[PlantUML Preprocessing, Including files](https://plantuml.com/preprocessing)

## Select source in a module

Add `!NAME` to an include target to select a wrapper ID or output name.
A numeric selector counts wrappers from zero. An import without a selector
uses the first wrapped body or the whole unwrapped fragment. The document's
own source and file name stay with the caller. An unclosed included envelope
ends at EOF and reports a warning with its original position.

Use `!includesub FILE!PART` to collect every matching `!startsub PART`
section in that file. The name is case-sensitive. Selected source retains
its physical row and column even when wrapper comments or embedded
`@pause` and `@append` controls are removed.

```sh
node examples/preprocess-include.mjs named
node examples/preprocess-subparts.mjs
node examples/preprocess-subparts.mjs all
```

The last two commands select a named subpart and expand a whole module,
respectively. A normal diagram or `!include` keeps statements inside
subparts and removes the boundary marker lines. An explicit selection
ends at the first `!endsub` boundary.

The pinned policy uses the first wrapped body of a local include and emits
a warning when it ignores a selector. Explicit subpart selectors remain
active. [PlantUML Sources, Include with identifier](https://plantuml.com/sources) ·
[PlantUML Preprocessing, Including files](https://plantuml.com/preprocessing)

## Compile or render with a resolver

Pass the same options to `compileText`, `parseText` or `validate` to expand
a single diagram before interpreting UML notation. Use `compileTextAsync`,
`parseTextAsync` or `validateAsync` with a promise-based resolver. For
rendering, supply a synchronous resolver under `preprocess`. Parse using
the async entry point first when rendering with a promise-based resolver.

```js
import { createMemoryIncludeResolver, renderSvg } from '@inkstick/core';

const include = createMemoryIncludeResolver({ 'locker.ink': 'class Locker' });
const svg = await renderSvg('!include locker.ink\nclass Ticket\nLocker -- Ticket', {
  preprocess: { include },
});
```

Compiler diagnostics identify the original module and include chain. A
metadata-enabled render preserves the original root source and the
expanded source consumed during that render.

## Supply an archive as a module resolver

Use [the ZIP and JAR library SDK](archive-libraries.md) to compile an
explicitly supplied archive in memory. Archive-relative includes share
the normal source reader and retain their member identities.

## Inspect prepared definition source

A [definition receipt](source-definition-receipts.md) displays an
`@startdef` header and keeps its preprocessing output and diagnostics.

## Independent document scopes

A source packet can include the same module in different envelopes.
Each document has its own include-once set and budgets. Imported
structural page controls apply before the export plan selects pages.
Use `compileDocumentSet(source, { include })` for the canonical packet
or `renderDocuments(source, { preprocess: { include } })` for images.
`compileDocumentSetAsync` and `parseDocumentSetAsync` accept promise-based
resolvers.

```sh
node examples/preprocess-document-set.mjs
```

## Local files and CLI

File-based CLI authoring resolves local modules relative to the including
file. Repeat `--include-path DIR` to add search directories. They are
searched in the given order after the including file's directory.
`--include-behavior` chooses the include reader policy explicitly.

`--charset NAME` selects the decoder for the root source, supplied
configuration files, local includes and local ZIP/JAR source members.
The default is UTF-8. `-charset NAME` is accepted for PlantUML command-line
compatibility. HTTP(S) modules and remote archives use UTF-8. Image
resources keep their binary bytes. This example sends ISO-8859-1 bytes
through stdin and emits Unicode text.

```sh
node -e "process.stdout.write(Buffer.from('title Colis reçu\nclass Dispatch', 'latin1'))" | node dist/cli.js compile - --charset ISO-8859-1
```

```sh
node dist/cli.js preprocess examples/include-workflow/dispatch.ink
node dist/cli.js compile examples/include-workflow/dispatch.ink
node dist/cli.js render examples/include-workflow/dispatch.ink --metadata -o output/dispatch.svg
```

To use this local capability in the SDK, supply
`createFileIncludeResolver({ paths, baseDirectory })` as the `include`
callback. It returns canonical file identities so aliases share the
include-once check.

The CLI resolves HTTP(S) includes alongside local files. A remote module's
relative includes use its final URL. `--include-path` adds local search
directories. The following loopback example serves both modules itself and
invokes the CLI with the redirected include.

```sh
node examples/preprocess-web-include.mjs output/web-module-cli.svg --cli
```

Use the [preprocessing runtime functions](runtime-functions.md) for
reproducible calendar captions, seeded selection, supplied variables
and frontend versions.

Use the [preprocessing string functions](scalar-builtins.md) to extract,
search and normalize captions before parsing diagrams.

Use the [source escapes](display-controls.md) to write literal variable
spellings and split authored rows into independent diagram statements.

## Decode source bytes in the SDK

Pass byte arrays through `createSourceDecoder(charset)` before compiling
source text. The decoder accepts UTF-8, US-ASCII, ISO-8859-1, UTF-16 and
standard labels available through the runtime's `TextDecoder`. Unqualified
UTF-16 uses the byte order mark and defaults to big endian. Invalid bytes
raise `SourceDecodingError` with a `source-encoding` diagnostic using the
source ID passed to the decoder.

```sh
node examples/source-byte-decoding.mjs
```

[Runnable Latin-1 example](../examples/source-byte-decoding.mjs)
· [Decode a local include](../examples/source-byte-include.mjs)

## Use HTTP modules in the SDK

Use `createWebIncludeResolver()` as the `include` option to
`preprocessTextAsync`, `compileTextAsync` or `compileDocumentSetAsync`.
The resolver normalizes HTTP and HTTPS URLs. A redirected module's final
URL gives nested includes their relative base and appears in diagnostics.
Named wrapper selectors, index selectors and subparts also work on these
modules. Once compiled, pass the canonical model to rendering.

```sh
node examples/preprocess-web-include.mjs output/web-module.svg
```

The example starts its own loopback server, follows a redirect and compiles
a relative include. Use `createMemoryIncludeResolver` to snapshot a supplied
bundle of URL-named files for deterministic source transport.

`createWebIncludeResolver({ headers, timeoutMs, fetch })` accepts optional
headers, a timeout in milliseconds and an injected Fetch implementation.
It copies supplied headers and sends them until the first cross-origin
redirect. Use headers for authentication and keep credentials out of URLs.

| Setting | Behavior |
| --- | --- |
| Byte limit | 4,000,000 bytes, checked before and during streaming |
| Redirect limit | Five HTTP(S) redirects |
| Timeout | 15 seconds by default, configurable from 1 to 300,000 ms |
| Cache | 256 normalized URL snapshots, with shared concurrent requests and least-recently-used eviction |
| Failure | Missing resources produce a located diagnostic, and failed requests can be retried |
| Encoding | UTF-8 with fatal decoding for invalid input |

SDK callers opt in by supplying the resolver. MCP callers pass supplied
module text as described below. [PlantUML Preprocessing](https://plantuml.com/preprocessing) ·
[Fetch §4.5](https://fetch.spec.whatwg.org/#http-redirect-fetch) ·
[URL §§4.4 and 4.7](https://url.spec.whatwg.org/#urls)

## Read the current source identity

Use `%filename()` and `%dirpath()` to display the file name and directory
of the source row being expanded. Included rows use the module's identity,
including its final URL after redirects. Wrapper IDs and output names
label document selection. Anonymous input gives both functions empty text.

```sh
node examples/preprocess-source-context.mjs
```

The CLI supplies the absolute name of a file input. SDK and MCP callers
can supply `sourceName` and explicit module identities.
[PlantUML Preprocessing, Builtin functions](https://plantuml.com/preprocessing)

## Check a supplied resource

Use `%file_exists(path)` in an expression or inline caption. It returns
`1` when the supplied resolver finds a resource and `0` for a missing
resource. The path is relative to the module that contains the call.
Resolver errors carry that module's line and expansion trace.

```sh
node examples/preprocess-resource-check.mjs
```

The example uses a supplied memory bundle to choose a branch. Sync and
async SDK entry points use the same expression order, including when a
resolver suspends the current expression. The CLI supplies its local and
HTTP resolvers. [PlantUML Preprocessing, Builtin functions](https://plantuml.com/preprocessing)

Use `%load_json(path)` to read a value using the same include resolver.
The function accepts a JSON object, array or scalar and keeps repeated
object keys and exact number spellings. Use the result in expressions or
display it in an [ordered data panel](json-data.md).

```sh
node examples/preprocess-resource-json.mjs
```

A missing resource points to the statement that asked for it. Malformed
JSON points to the call. Input and JSON data budgets still apply, and
SDK and MCP callers supply the resource text through their resolvers.
[PlantUML Preprocessing JSON, Loading data](https://plantuml.com/preprocessing-json)

## Supply modules to MCP

In `inkstick_validate` or `inkstick_render`, pass `preprocess: { sourceName,
modules, includeBehavior }`. The module map contains source text keyed by
POSIX name. `sourceName` controls relative resolution and can be omitted.
The two tools resolve only the supplied modules. They use the same envelope,
subpart and documented or pinned policies as the SDK. Failures retain module
locations and the root include chain. `inkstick_notations` describes the
available options and bundle limits.

## Assign and expand scalar values

Use `!$name = EXPRESSION` for a scalar value and `!$name ?= EXPRESSION`
to set a default. The reader expands known variables in source text and
include targets. The SDK accepts initial `variables` in its preprocessing
options. Each source envelope has its own scope, and modules within that
envelope share its values.

Use signed 32-bit integers for arithmetic. Compare integer or text values,
concatenate text with `+`, and parenthesize expressions to group operations.
Legacy `!define NAME TEXT` and `!undef NAME` define and remove raw text
substitutions. `!log MESSAGE` records an expanded message and its original
position in the preprocessing result.

```sh
node dist/cli.js preprocess examples/preprocess-values.ink
node dist/cli.js compile examples/preprocess-values.ink
```

[PlantUML Preprocessing, Variable definition and Logging](https://plantuml.com/preprocessing)

## Conditions and while loops

Use `!if`, `!elseif`, `!else` and `!endif` to select a source branch.
`!ifdef` and `!ifndef` can test names. Conditions can also use
`%true()`, `%false()`, `%not(expression)` and `%variable_exists("name")`.
An inactive branch leaves its source and include directives unevaluated.

Use `!while CONDITION` and `!endwhile` to emit repeated source rows.
Iterations share the current variable scope, and each evaluation and
emitted statement counts toward the preprocessing budgets. Use explicit
block closers. An open conditional at an envelope end produces a warning.

```sh
node dist/cli.js compile examples/preprocess-conditions.ink
```

[PlantUML Preprocessing, Conditions and While loop](https://plantuml.com/preprocessing)

## Use JSON data in source

Assign JSON arrays and objects with `!$name = ...`, including multiline
literals. Use `$name.property` and `$name[index]` to select values.
`%str2json(text)` reads a JSON string as data. Missing own properties
expand to empty text. `!foreach ITEM in ARRAY` visits the array in its
original order and ends with `!endfor`.

JSON numbers retain their exact spelling in source display, including
decimals, exponents and large integers. Expression arithmetic uses
signed 32-bit source integers. JSON objects retain their authored entry
order, with the last matching value used for property lookup.

```sh
node dist/cli.js compile examples/preprocess-json.ink
node dist/cli.js compile examples/preprocess-json-inspection.ink
```

Use `%size(value)` to count all object entries (including duplicate names),
array items or UTF-16 units in plain source text. Numbers, Booleans and
JSON null have size zero. A JSON string returned directly by `%str2json`
or bound by `!foreach` also has size zero. An indexed or named string
member and the result of `%string(value)` are ordinary source text.

`%get_json_type(value)` returns `object`, `array`, `string`, `number`,
`boolean` or `json` (for null). `%get_json_keys(value)` returns an object’s
keys in their authored order, including duplicates. It returns an empty
array for an array and reports a source error for a scalar.
`%json_key_exists(object, key)` returns `1` for a matching own string key
and `0` otherwise. This checks presence even if the latest value is null.

[PlantUML Preprocessing JSON](https://plantuml.com/preprocessing-json) ·
[RFC 8259 §§3–7](https://www.rfc-editor.org/rfc/rfc8259#section-3)

### Append and remove entries

`%json_add(object, key, value)` appends an entry, even for a repeated name.
`%json_remove(object, key)` removes the last matching entry and exposes the
earlier value if the name appeared before. Both functions return new data
when an edit changes the container. The original variables keep their values.

`%json_add(array, value)` appends an item; an optional third argument is
ignored for an array. `%json_remove(array, index)` uses a zero-based source
integer. String or JSON-number indices and indices outside the array leave
it unchanged. Explicitly converted JSON scalars pass through either edit.
Use `%intval(value)` when an integer-only function needs a numeric value
read from JSON data.

```sh
node dist/cli.js compile examples/preprocess-json-history.ink
```

[PlantUML Preprocessing JSON, %json_add and %json_remove](https://plantuml.com/preprocessing-json)

### Replace, patch and merge

`%json_set(object, key, value)` replaces the last matching entry in place
or appends a missing key. `%json_set(array, index, value)` replaces an
existing item with the same source-integer index policy as removal.
The two-argument form `%json_set(object, patch)` updates nested fields
when both values are objects and keeps fields absent from the patch.
Other two-argument combinations keep the first value.

`%json_merge(first, second)` replaces whole fields in an object or
concatenates two arrays. Merging an object with an array keeps the first
container. Two JSON scalars keep the first value. A container paired with
a scalar produces a source error. Both inputs remain available unchanged.

```sh
node dist/cli.js compile examples/preprocess-json-patch.ink
```

[PlantUML Preprocessing JSON, %json_set and %json_merge](https://plantuml.com/preprocessing-json)

## Reuse computed values

Use [return functions](preprocess-functions.md) to reuse an expression
with positional arguments across statements in the same source envelope.
Use [procedures](preprocess-procedures.md) to emit multiple diagram rows from
a shared body. [Legacy text macros](preprocess-macros.md) support function-like
`!define` source.

## Check and inspect preprocessing

Use `!assert CONDITION` or `!assert CONDITION : MESSAGE_EXPRESSION` to
stop at a failed expectation. The message expression runs only when the
condition fails. A failure preserves earlier log entries and completed
source rows in the preprocessing result.

`!dump_memory LABEL` records the current variables in sorted name order.
The SDK labels this entry `memory-dump`. `%boolval` converts explicit
`true`, `false`, `1` or `0` data, and `%get_variable_value` reads a
name computed from an expression.

[PlantUML Preprocessing, Logging, !assert and Dump memory](https://plantuml.com/preprocessing)

## Supply initial variables and see receipts

The CLI accepts repeatable `-DNAME=VALUE` or `--define NAME=VALUE` with
text. Values are strings. MCP accepts passive JSON data in
`preprocess.variables` and returns ordered `logs` in its progress or error
record. SDK validation and parse errors also preserve these receipts.

```sh
node dist/cli.js preprocess examples/preprocess-values.ink '-D$slots=3' --json
node dist/cli.js render examples/preprocess-values.ink '-D$slots=3' --verbose -o output/compartments.svg
```

The CLI writes ordinary logs to standard error, keeping standard output
available for source, JSON or image bytes. Use `--verbose` to print memory
dumps. A failed assertion retains earlier logs.

[Source configuration fragments](source-configurations.md) add ordered SDK defaults,
callables, and resources to an authored diagram.
