# Author source catalogs in memory

Use `createMemorySourceCatalog` for reusable modules supplied by the
caller. A standard library has a name, optional version and source
description, and a dictionary of source modules. The resolver accepts
`<library/member>` and checks `.puml` and `.iuml` when the member omits an
extension. Library names are case-insensitive, while member names follow
their authored case. Relative includes start beside the calling member.
Pass the result as the compiler's `catalog` option. Preprocessing checks
it before the containing archive, explicit include resolver and other
imported archives. Both synchronous and asynchronous compilation accept
the same catalog.

```sh
node examples/memory-source-catalog.mjs > dispatch.json
inkstick validate dispatch.json
```

Each module can be a string or a `{ id, source }` record. String modules
receive portable `stdlib:///` or `theme:///` identities. Use an explicit
ID to preserve a location from a caller-managed source. The catalog
captures immutable text when created. Catalog lookups perform no file IO.

Themes can use the same storage for named source and local modules.
An optional `themeModules` dictionary supplies shared auxiliary source.
Each theme's root has the member name `puml-theme-NAME.puml`. Use the
catalog's `include` callback with the text compiler to resolve it.

The catalog admits up to 256 themes, 256 standard libraries and 1,000
modules. Module text is limited to 200,000 characters, with a total
bundle limit of 4 million characters. The SDK exposes the bounds as
`catalogLimits` and reports invalid catalog inputs with `CatalogError`.

[Runnable library example](../examples/memory-source-catalog.mjs) · [PlantUML preprocessing](https://plantuml.com/preprocessing)

## Combine providers

Pass catalogs to `combineSourceCatalogs` in lookup order. The first
provider that supplies a module wins. Shared library metadata and member
snapshots follow the same precedence. A library appears in
`standardLibraryModules` only when every provider for it supplies its
member snapshot.

```sh
node examples/combined-source-catalog.mjs
```

## Capture installed source directories

Pass `themePaths` or `standardLibraryPaths` to `createFileSourceCatalog`.
Each theme directory can contain `puml-theme-NAME.puml` and its auxiliary
source. Each standard-library root contains one directory per library.
Search roots apply in order. Files are captured once and their real paths
remain available to source diagnostics. UTF-8 is the default. Supply
`decode: createSourceDecoder(charset)` for another charset.

```sh
node examples/file-source-catalog.mjs
```

## Discover available source from a diagram

Use `%get_all_stdlib()` for the library names and
`%get_all_stdlib(detailed)` for their metadata. An argument selects the
detailed form. `%get_all_theme()` returns the available theme names.
These functions report the source catalog for the current compilation
as JSON values that the preprocessor can index and iterate.

```sh
node examples/source-catalog-discovery.mjs
```

### Style a standalone specimen page

Commands such as `emoji 26`, `listopeniconic`, `listfonts`, and
`colors chocolate` can share a standalone document with supported
`skinparam` or `<style>` declarations. A migration notice is placed
above the specimen rows. The notice stays plain text, while the
specimens keep their rich captions and artwork. PlantUML MIT 1.2026.8
renders only the specimen rows for this example.

```sh
npm run examples -- styled-emoji-catalog
```

[Styled emoji specimen](../examples/styled-emoji-catalog.ink) · [PlantUML Creole](https://plantuml.com/creole) · [PlantUML Skinparam](https://plantuml.com/skinparam)

## Apply a theme source

Use `!theme NAME` to apply a named theme from the current catalog.
`!theme NAME from LOCATION` looks for `puml-theme-NAME.puml` in a local
directory, an explicit HTTP(S) directory, or a `<library>` namespace.
Supply the corresponding include resolver when compiling through the SDK.
Theme source runs at its authored position through the normal preprocessor.
`!theme _none_` leaves existing style statements in place.

```sh
node dist/cli.js render examples/supplied-theme.ink -o dispatch.svg
```

[Runnable local theme](../examples/supplied-theme.ink) · [PlantUML “Themes”](https://plantuml.com/theme)

## Use a built-in theme

The `builtinThemeNames` SDK array lists the 44 preset names, including
`_none_`. Choose one with `!theme bluegray`. Explicitly supplied catalogs
take precedence over the built-in names. Some themes provide message
helpers such as `$success("Slot confirmed")`.

```sh
node dist/cli.js render examples/stock-theme.ink -o loading.svg
```

[Runnable stock theme](../examples/stock-theme.ink) · [PlantUML theme list and message helpers](https://plantuml.com/theme)

## Supply catalogs to MCP

Send the catalog in `preprocess.catalog` to validation, rendering or
freshness checks for text input. Theme members and standard-library
members take plain strings and receive portable source identities.
The example supplies a theme, a shared palette file and a library member
in one request.

```sh
node examples/source-catalog-mcp.mjs > dispatch.svg
```

[Runnable stdio MCP example](../examples/source-catalog-mcp.mjs)

## Load locally installed source

Point the CLI to theme directories with `--theme-path` and to directories
containing library namespace folders with `--stdlib-path`. Both options
can repeat in search order. Local modules use the same `--charset`
as the source document and its ordinary includes.

```sh
node dist/cli.js render examples/source-catalog-installation/loading.ink \
  --theme-path examples/source-catalog-installation/palette \
  --stdlib-path examples/source-catalog-installation/stdlib -o loading.svg
```

[Runnable installation](../examples/source-catalog-installation/loading.ink) · [PlantUML Standard Library](https://plantuml.com/stdlib)

## List and export installed libraries

`stdlib` lists the namespaces in the roots you provide. Use
`--extract-stdlib DIR` to write the captured text under the same
namespace and member paths. The original source and line endings are
preserved as UTF-8. Extraction rejects destination symlinks below the
selected directory. The compatibility alias `-extractstdlib` writes to
`./stdlib`.

```sh
node dist/cli.js stdlib --stdlib-path examples/source-catalog-installation/stdlib \
  --extract-stdlib ./exported-libraries --json
```

[PlantUML Standard Library, “List of Standard Library”](https://plantuml.com/stdlib)

## Set the initial source theme from the CLI

`--source-theme NAME` applies a named import after configuration files and
before the body of each independent text document. Use it with a built-in
name or a name from `--theme-path`. Later authored styling follows the
ordinary source cascade. `--theme` selects base appearance separately.

```sh
node dist/cli.js render examples/source-theme-default.ink --source-theme bluegray -o gates.svg
```

[Runnable command-line default](../examples/source-theme-default.ink)

## Draw a source catalog

A standalone `help themes` document lists the current themes.
A standalone `stdlib` document lists available library namespaces and
their supplied metadata. Both produce ordinary canonical documents with
measured caption blocks that can be exported like other diagrams.

```sh
node dist/cli.js render examples/source-catalog-displays.ink \
  --theme-path examples/source-catalog-installation/palette \
  --stdlib-path examples/source-catalog-installation/stdlib --output-dir ./catalog-pages
```

[Runnable two-document source](../examples/source-catalog-displays.ink)

## Inspect fonts, sprites and colors

Use `listfonts [sample]` to compare the bundled and explicitly registered
faces. `listsprites` lists sprites already declared in the source and its
includes. `colors` lists names, while `colors steelblue` displays nearby
swatches. Each command makes a standalone document.

```sh
npm run examples -- source-font-catalog source-sprite-list source-color-catalog
```

[PlantUML fonts](https://plantuml.com/font) · [PlantUML sprite listings](https://plantuml.com/sprite#listing-sprites) · [PlantUML color specimens](https://plantuml.com/color#view-colors-in-plantuml)
