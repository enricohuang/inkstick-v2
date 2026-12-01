# Style source captions

## Stereotype labels and spots

Write stereotype groups after a supported element declaration. The
groups can supply ordered captions and select presentation. Classifier
and participant spots have their own measured glyph, outline and fill.

```sh
npm run examples -- component-source-stereotypes sequence-participant-stereotypes-source
```

[Classifier symbols](classifier-symbols.md) · [Spot style rules](spot-style-rules.md)

## Alignment wrap and padding

Set the alignment of rows separately from the placement of a caption
block. A wrap width sets its available measured width. Padding adds
space inside the enclosing shape. Renderers use the same chosen font
for measuring and drawing the caption.

```sh
npm run examples -- document-wrap-source legacy-padding-notices
npm run examples -- registered-font-classifier registered-font-document
```

[Display controls](display-controls.md) · [Text padding](text-padding.md) · [Captured fonts](font-snapshots.md)

## Rich links and comments

Use `[[URL Caption]]` for a link in the display text. Links can also be
assigned to whole elements, members or arrows with their respective
syntax. Tooltip and link geometry follow the measured text. Use an
apostrophe on a source line to write a compact source comment.

```sh
npm run examples -- linked-document-title relationship-url-suffixes
```

[Rich text](rich-text.md) · [PlantUML Creole](https://plantuml.com/creole) ·
[PlantUML common source commands](https://plantuml.com/commons)
