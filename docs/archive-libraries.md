# Read source from a ZIP or JAR library

Use the SDK to read a library from supplied bytes and pass its include
capability to the preprocessor. The runnable example reads an original ZIP
containing a Deflate-compressed diagram and two stored modules.

```sh
npm run build
node examples/archive-read.mjs
```

`dispatch/route.ink` includes `labels.ink`. The compiler first looks next to
the including member, so it uses `dispatch/labels.ink`. If the sibling
lookup misses, the reader checks the literal request and then its normalized
POSIX spelling. Diagnostics and include-once checks use stable member IDs
such as `archive:///dispatch.zip/dispatch/labels.ink`.

`createArchiveLibrary(bytes, { id, decode })` snapshots the archive on
creation and indexes it on the first member lookup. ZIP names and source
bodies use UTF-8. For a different source encoding, supply
`decode(bytes, memberId)` explicitly. The decoder receives its own copy of
the member bytes and runs once per source member. The optional `image`
callback returns the member ID and a fresh byte copy for explicit use.

For direct inspection, construct a `ZipArchiveReader(bytes)`. Its frozen
`names` list contains unique file members in archive order. Use
`has(name)` for a precise member name and `read(name)` for an independent
byte copy. The example lists a ZIP with local ZIP64 size fields.

```sh
node examples/archive-inspect.mjs
```

The SDK reads stored and Deflate members on demand, including ZIP64
directories, member sizes and streamed descriptors. It validates the central
directory, matching local metadata, streamed data descriptors, expanded
length and CRC. Members stay in memory, including when a JAR contains
compiled classes. Missing members return `undefined`. Invalid archives
throw `ArchiveError`, with `unsupported` tracking format and resource limits.

| Limit | Maximum |
| --- | --- |
| Supplied archive | 16,000,000 bytes |
| Declared expanded archive | 64,000,000 bytes |
| Expanded member | 4,000,000 bytes |
| Entries | 10,000 |
| Member name | 8,000 UTF-16 code units |

The ZIP reader uses the layout and checks in the public
[PKWARE ZIP APPNOTE 6.3.10, §§4.3.7, 4.3.9, 4.3.12–4.3.16, 4.5.3, and 4.6.9](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT)
and [RFC 1951 §3](https://www.rfc-editor.org/rfc/rfc1951.html#section-3).

## Look up libraries by name

Use `createMemoryLibraryResolver({ name: bytes })` for a supplied bundle.
It snapshots each entry and accepts up to 64 libraries and 64,000,000 bytes
total. Bundle names use portable POSIX paths or normalized HTTP(S) URLs.
For example, a diagram from `https://example.org/revisions/diagram.ink` can
resolve a bundled `./dispatch.zip` beside it with the same URL base rules as
an ordinary include. Duplicate normalized names are rejected.

Use `createFileLibraryResolver({ baseDirectory, paths, decode })` when the
caller chooses filesystem access. A relative lookup checks the including
file's directory, or `baseDirectory` for an anonymous source, then each
configured directory in order. A filesystem resolver returns a stable
snapshot for each real path and shares it with symlink aliases. Web and
archive member origins stay in their own namespace.

Both callbacks accept a request with `target`, `location` and optional
`from`. A matching library exposes the same `include` callback as
`createArchiveLibrary`. Run the same example with either resolver.

```sh
node examples/archive-resolvers.mjs
node examples/archive-resolvers.mjs file
```

## Resolve web libraries explicitly

Use `createWebLibraryResolver({ headers, timeoutMs, fetch })` to resolve an
HTTP(S) archive. HTTP(S) callers can use relative targets. The resolver uses
the final URL after redirects as the library ID. Members inside the archive
still use their archive-relative namespace.

```sh
node examples/archive-web.mjs
```

The example starts a loopback server, follows a redirect and compiles its
supplied archive. The web resolver reuses the
[explicit HTTP module transport](preprocessing.md#use-http-modules-in-the-sdk)
with a 16,000,000-byte archive limit. It caches 256 request URLs and up to 64
library snapshots. Concurrent requests for the same URL share one fetch.
Missing responses return `undefined`, and failed requests can be retried.
Supplied headers are copied and dropped on the first cross-origin redirect.

## Import a library within a diagram

Pass a `library` resolver to `preprocessText`, `compileText` or
`parseText`. Use their async entry points for an HTTP resolver. In source,
`!import PATH` adds a library to the module search order and later
`!include` rows expand individual members in caller scope.

```sh
node examples/archive-import.mjs
```

The example supplies bytes explicitly and expands a variable in an archive
path. Directives execute in source order. Imports inside an inactive
conditional produce no lookup. Registering a library emits no source and
doesn't read its individual members. Repeated imports with the same ID add
one search entry.

An explicit root include resolver has priority over the archives in import
order. While expanding an archive member, lookups check the containing
archive first, then the explicit resolver and the ordinary import order.
Named wrapper and subpart selection work inside archives. The
`plantuml-1.2026.8` policy preserves literal quotes in an import path and
honors the documented archive selectors.

`%file_exists(path)` and `%load_json(path)` use the same search rules. An
invalid archive reports a diagnostic where the member was requested.
Importing more than 64 archives or 64,000,000 supplied bytes in one source
execution reports a resource-limit diagnostic.

[PlantUML Preprocessing, Building custom library](https://plantuml.com/preprocessing)

## Share libraries across a document set

A source packet shares imported library search paths across its envelopes
in source order. Each envelope has an independent variable scope, seeded
runtime and include-once set. A named library imported by the first diagram
can supply a member to the second. A lookup can use only the libraries
imported by its position in the packet.

```sh
node examples/archive-packet.mjs
```

Use `compileDocumentSet` or `parseDocumentSet` with a synchronous library
resolver, or their async counterparts with an HTTP resolver. The packet
example loads a ZIP once, and the output keeps separate `intake` and
`review` documents. Reusing a library resolver for another compilation gives
that source packet a fresh search order.

## Use a source library in the CLI

The CLI supplies local and HTTP(S) archive lookups to `preprocess`,
`compile`, `validate` and `render`. A relative local import starts in the
including file's directory. Repeat `--include-path DIR` to add library and
module search directories. An HTTP(S) module resolves its relative archive
imports from the module's final URL.

```sh
node dist/cli.js preprocess examples/archive-library/dispatch.ink
node dist/cli.js compile examples/archive-library/dispatch.ink
node dist/cli.js render examples/archive-library/dispatch.ink --metadata -o output/archive-dispatch.svg
```

Metadata retains the authored import and the expanded member text.
Rendering a canonical model from `compile` consumes that model and needs no
library resolver.

## Supply ZIP or JAR bytes in MCP

In `inkstick_validate`, `inkstick_render` or `inkstick_check_freshness`,
send a map of archive names to standard padded Base64 under
`preprocess.archives`. The diagram selects one by name with `!import`.
MCP uses the supplied bundle and optional `preprocess.modules` text.
A URL-named archive can satisfy a relative import when the caller supplies
that URL in the bundle.

```sh
npm ci
npm run build
node examples/archive-mcp.mjs
```

Validation and rendering report library construction errors at
`preprocess.archives`. A malformed or
unsupported member read during source execution identifies the physical
include row and its call chain. `inkstick_notations` reports the archive
formats and size limits. [RFC 4648 §§3.5 and 4](https://www.rfc-editor.org/rfc/rfc4648.html#section-3.5)
