# Give SVG output an accessible title and description

Set `exportOptions.svg.title` and `exportOptions.svg.description` in
canonical JSON or JavaScript builder options. The SVG root's descriptive
text is separate from the diagram's visible heading and captions.

```sh
npm run build
node dist/cli.js render examples/svg-accessibility.json \
  --metadata -o output/dispatch-accessible.svg
```

The SVG uses the description fields as literal text in `<title>` and
`<desc>`. Each field can be set independently. When an override is
omitted, the export uses the diagram's title or description. The default
description lists graph elements and relationships, Sequence participants,
or Timing tracks. An explicitly empty override stays empty.
ARIA references identify the descriptive elements.

SVG description overrides also follow exported physical tiles and logical
Sequence pages. Changing descriptive text preserves the diagram layout and raster pixels.

[W3C SVG 2 §5.7, The desc and title elements](https://www.w3.org/TR/SVG2/struct.html#DescriptionAndTitleElements)
[W3C SVG 2 Appendix C.1, Accessibility support](https://www.w3.org/TR/SVG2/access.html#AccessibilityAndSVG)
[PlantUML SVG, Option for SVG](https://plantuml.com/svg)

## Set the alternatives in source

```sh
node dist/cli.js render examples/svg-accessibility.ink \
  --metadata -o output/dispatch-source.svg
```

Use `!option svgTitle "Dispatch desk and receipt"` and
`!option svgDesc "The Desk class issues a Receipt"`. Quotes keep spaces
in a value. The last executed declaration of each field wins. Active
includes, configurations and procedures can supply the same options.

These directives are preprocessing effects. The emitted option rows and
physical source locations remain available in `preprocessed.svgOptionDirectives`.
Definition receipts report ignored options from their preparation phase.
Each independent document otherwise uses its own settings.
