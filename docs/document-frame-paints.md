# Document frame paints

Use `titleFrameStyle` for the title box and `frameStyle` inside a
header, footer, caption, or legend. A frame can have a background,
a perimeter color or two-stop stroke gradient, a width, and a
custom dash pattern. The text keeps its own styling.

```json
{
  "title": "Inbound inspection",
  "titleFrameStyle": { "background": "aliceblue", "color": "#2d5870", "width": 3 },
  "legend": {
    "text": "Solid lines show ownership.",
    "frameStyle": { "color": "#755d2a", "line": "dashed" }
  }
}
```

Visible backgrounds and scalar perimeter colors reserve room around
the annotation. A width, dash pattern, or stroke gradient can adjust
an existing outline. Legends have an outline by default. Use width
zero to hide the outline while retaining the frame’s dimensions.
An explicit `fill: "none"` suppresses the background.

Build and render the [annotated Class example](../examples/document-frame-paints.json).

```sh
npm run build
npm run examples -- document-frame-paints
```

`fill` also accepts `hachure`, `cross-hatch`, `dots`, `zigzag`,
`dashed`, and `zigzag-line`. Pattern ink repeats from the measured
box origin, uses the diagram seed, and can sit over a literal or
gradient background. Line-based patterns also respect the frame’s dash
spacing. A zero-width outline still leaves the pattern. Try the
[pattern example](../examples/document-frame-patterns.json).
[SVG 2 §14.3, Patterns](https://www.w3.org/TR/SVG2/pservers.html#Patterns)

```sh
npm run examples -- document-frame-patterns
```

Use `titleStyle.text` or a block’s `style.text` for lettering. It
accepts a color, size, bold and italic settings, a portable
font name, and text alignment within the measured box. Use `mono` for
the bundled monospaced face. A style that names `Courier New` can bind
it with `"fontAliases": { "Courier New": "mono" }` in the diagram. A size
of zero suppresses ordinary glyphs while keeping the measured document row.
Inline Creole spans can supply their own size or color. Frame paint
and text paint resolve separately, including when a block uses both
`style` and `frameStyle`. [PlantUML style properties](https://plantuml.com/style-evolution)

```sh
npm run examples -- document-typography
```

[Typography example](../examples/document-typography.json)

Set `text.weight` to an integer from 100 through 900. Bundled regular
faces use a measured stroke for weights above 400. A `bold` shortcut in
the same declaration takes precedence. Later rules or inline emphasis
can replace the weight while retaining the other text settings.
[CSS Fonts Level 4 §2.2](https://www.w3.org/TR/css-fonts-4/#font-weight-prop)

```sh
npm run examples -- document-weights
```

[Font weight example](../examples/document-weights.json)

A `conditional-color` selects `light` lettering on a light background
and `dark` lettering on a dark background. Each branch is a literal
color. The lettering uses its frame’s background when present. A fully
transparent frame inherits the page. Set `contrastBackground` to
`"page"` to always use the page. A scalar background with partial alpha
is evaluated over white. Gradients always select the `dark` branch.
Inline Creole colors can still override the default. [PlantUML Colors, Automatic Font Color](https://plantuml.com/color)

```json
{
  "text": {
    "color": { "kind": "conditional-color", "light": "#092847", "dark": "#fff3b7" }
  }
}
```

The [contrast example](../examples/document-contrast.json) uses the same
conditional color for the title and legend over different backgrounds.

```sh
npm run examples -- document-contrast
```

Place `padding` and `margin` in `titleStyle` or the annotation’s `style`.
Padding adds space inside the frame around its text. Margin changes where
the entire box sits and how much space it reserves on the sheet. Both
accept one logical distance or an object with `top`, `right`, `bottom`,
and `left`. Set `padding` to zero to clear the default clearance. The
sheet’s `pageStyle.margin` still applies around the whole drawing.
[CSS Box Model Level 3 §2.1](https://www.w3.org/TR/css-box-3/#box-edges)

```sh
npm run examples -- document-spacing
```

[Spacing example](../examples/document-spacing.json)

Set `style.text.wrapWidth` to limit the measured width of an annotation’s
plain prose, Creole paragraphs, and Creole headings. It uses the actual
font, size, and emphasis. Heading continuations keep their heading size.
An explicit zero keeps authored rows and spacing. A positive width
breaks long words at grapheme boundaries. Frame padding adds to the
content width, and a single glyph can extend beyond a very narrow limit.
[PlantUML CSS-like styles, MaximumWidth](https://plantuml.com/style-evolution)

```sh
npm run examples -- document-wrapping
```

[Wrapping example](../examples/document-wrapping.json)

Creole lists and trees also wrap at a positive `wrapWidth`. Continuations
align under the item text and share its indentation. A number, bullet, or
tree branch stub appears once for each authored item. Try the
[outline example](../examples/document-outline-wrapping.json).
[PlantUML Creole, List and Tree](https://plantuml.com/creole)

```sh
npm run examples -- document-outline-wrapping
```

Fenced `<code>` wraps as literal text in the bundled mono face. Tabs
expand before measurement. A labeled horizontal rule reserves a gap
for its wrapped label, and it can extend to match a wider sibling block.
The [code and horizontal-rule example](../examples/document-code-wrapping.json)
includes both solid and dotted labels. [PlantUML Creole, Code and Horizontal lines](https://plantuml.com/creole)

```sh
npm run examples -- document-code-wrapping
```

Table cells wrap inside one measured column grid. A narrow width can
still produce a wider table when its columns need room for glyphs or
words. Ragged rows retain the full grid, and cell fills and alignment
continue to apply to every wrapped line.
[PlantUML Creole, Table](https://plantuml.com/creole)

```sh
npm run examples -- document-table-wrapping
```

[Table example](../examples/document-table-wrapping.json)

Explicit cell fills can select the conditional lettering branch for each
cell. Row fills decorate the table and text without a cell fill uses
the surrounding annotation’s surface. For cell contrast, partial alpha
uses the fill’s RGB channels and full transparency selects the light
surface. A table border uses its authored stroke or the annotation’s
foreground against its frame. Try the
[cell contrast example](../examples/document-table-contrast.json).

```sh
npm run examples -- document-table-contrast
```

Reusable canonical `styleRules` can select `title`, `header`, `footer`,
`caption`, or `legend`. Their `-frame` counterparts select only the
painted box. A selector can name a diagram family. Each property is
resolved independently. Rules marked `source-order` assign defaults
before canonical rules, and ties resolve in declaration order.
Inline `style.text` and `frameStyle` can override individual fields.

```sh
npm run examples -- document-style-rules
```

[Reusable annotation example](../examples/document-style-rules.json)

Compact source accepts `BackgroundColor`, `LineColor`, `LineThickness`,
and `LineStyle` in a `<style>` block for `title`, `header`, `footer`,
`caption`, and `legend` frames. A family scope can select its legend.
Backgrounds and strokes can use two-stop gradients. For gaps, `LineStyle`
accepts two lengths such as `6-2`. These declarations compile to the
same canonical `-frame` rules. [PlantUML stylesheet properties](https://plantuml.com/style-evolution)

```sh
npm run examples -- document-frames-source
```

[Compact frame example](../examples/document-frames-source.ink)

`FontColor` in the same compact role selects the lettering. Write a
literal color or use `#?LIGHT:DARK` to select a branch against the
annotation’s surface. A foreground gradient supplies its first color.
The [compact foreground example](../examples/document-foreground-source.ink)
uses the same two branches over light and dark frames.
[PlantUML Colors, Automatic Font Color](https://plantuml.com/color)

```sh
npm run examples -- document-foreground-source
```

Compact `FontStyle` accepts `bold`, `italic`, `plain`, `normal`, and an
integer weight. A weight outside 100 through 900 is clamped when it
fits a signed 32-bit integer. Unrecognized values use plain text and
report a located warning. [PlantUML stylesheet properties](https://plantuml.com/style-evolution)

```sh
npm run examples -- document-weights-source
```

[Compact font weight example](../examples/document-weights-source.ink)

Use an unsigned integer for compact `FontSize`. Source values retain
their ASCII digits, so a decimal or a unit can change the intended size.
Values without digits use 14 pixels. A size of zero keeps the row and
hides its ordinary glyphs. A matching, winning value above 2147483647
is a source error. [PlantUML stylesheet properties](https://plantuml.com/style-evolution)

```sh
npm run examples -- document-sizes-source
```

[Compact font size example](../examples/document-sizes-source.ink)

Compact `Padding` and `Margin` apply to annotation roles. Write one to
four nonnegative integers in top, right, bottom, and left order. Double
quotes may surround the shorthand. Use `0` to clear an earlier value.
The source reader reports a fallback for decimals or units, and the
canonical fields still accept fractional logical distances.

```sh
npm run examples -- document-spacing-source
```

[Compact spacing example](../examples/document-spacing-source.ink)

In compact source, `legend { MaximumWidth 175 }` wraps its measured
rows. `HorizontalAlignment center` can center those rows while a
`legend bottom right` declaration positions the whole box on the right.
The alignment property also applies to the other annotation roles.
Use `MaximumWidth 0` to keep authored breaks. [PlantUML stylesheet properties](https://plantuml.com/style-evolution)

```sh
npm run examples -- document-wrap-source
```

[Compact wrapping example](../examples/document-wrap-source.ink)

A global compact `root` supplies element paint, the sheet background,
and the metadata strokes. `root { BackgroundColor Ivory }` clears
earlier metadata fills so the sheet shows through. A subsequent role
can restore its own fill. A family-qualified `root` scopes the element
paint and applicable sheet and legend defaults to that family.
`objectDiagram { root { ... } }` selects the Object boxes.
[PlantUML stylesheet properties](https://plantuml.com/style-evolution)

```sh
npm run examples -- document-root-paint
```

[Root paint example](../examples/document-root-paint.ink)

Global `root` text properties can set typography or spacing for the
ordinary annotations. Root `Margin` also sets the outer sheet margin.
In compact Activity and Flowchart source, the sheet uses half the
authored margin and annotation boxes use the full distance. Family
roots supply their legend defaults. Direct role declarations can
override individual fields in source order.

```sh
npm run examples -- document-root-type
```

[Root typography and spacing example](../examples/document-root-type.ink)

Legacy flat `skinparam` directives accept `titleBackgroundColor`,
`titleBorderColor`, and `titleBorderThickness`, along with the equivalent
`legend` names. These declarations and compact CSS assign individual
frame fields in source order. Use the CSS role for other annotation
frame paint. [PlantUML Skinparam](https://plantuml.com/skinparam)

```sh
npm run examples -- document-legacy-frame
```

[Legacy frame example](../examples/document-legacy-frame.ink)

The same legacy fields can appear on separate lines inside
`skinparam title {` or `skinparam legend {`, with a closing brace on
its own line. An unnamed `skinparam {` block can group the full
field names. [PlantUML Skinparam](https://plantuml.com/skinparam)

```sh
npm run examples -- document-legacy-block
```

[Legacy block example](../examples/document-legacy-block.ink)

An unnamed `skinparam` block can set `BackgroundColor`,
`DiagramBorderColor`, and `DiagramBorderThickness` for the entire
sheet. Set a separate `TitleBackgroundColor` for the title box.
A later border field replaces the earlier value for that field.
[PlantUML Skinparam](https://plantuml.com/skinparam)

```sh
npm run examples -- document-legacy-sheet
```

[Legacy sheet example](../examples/document-legacy-sheet.ink)

The five legacy metadata roles accept `FontColor`, `FontSize`, and
`FontStyle`. Write `skinparam TitleFontSize 28` or put `FontSize 28`
on its own line inside `skinparam title {`. Color and emphasis in
legacy declarations use unquoted values. An explicit role declaration
and a stylesheet property can override one another in source order.
[PlantUML Skinparam](https://plantuml.com/skinparam)

```sh
npm run examples -- document-legacy-type
```

[Legacy typography example](../examples/document-legacy-type.ink)
