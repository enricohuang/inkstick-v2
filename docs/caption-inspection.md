# Inspect caption text

Use `textContentPlainText(content)` with a layout caption string or a
typed rich presentation row. A string is returned verbatim. A rich
or styled row supplies the `plainText` it already carries for display
and inspection.

For authored Creole, use `richPlainText` for inline syntax or
`richDocumentPlainText` with `parseRichDocument` for blocks. Canonical
JSON authoring continues to use strings for captions.

```sh
node examples/caption-inspection.mjs
```

[Parcel caption inspection](../examples/caption-inspection.mjs)
