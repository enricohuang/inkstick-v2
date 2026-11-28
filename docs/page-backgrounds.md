# Page backgrounds

Set `pageStyle.background` to a literal color or a two-stop gradient in
canonical diagram JSON. The same page paint works in both rendering
styles and leaves measured geometry and relationship directions intact.

```json
{
  "pageStyle": {
    "background": {
      "kind": "linear-gradient",
      "from": "#eef6ff",
      "to": "#d4eadb",
      "direction": "diagonal-down"
    }
  }
}
```

Directions are `horizontal` from left to right, `vertical` from top to
bottom, `diagonal-down` from top left to bottom right, and `diagonal-up`
from bottom left to top right. Stops accept CSS color names, hexadecimal
colors and `transparent`. Both styles preserve explicit alpha.
The page uses one gradient across its full measured width and height.
A physical tile shows its selected part of that gradient.

Run the [Class example](../examples/page-background.json) through the
gallery and print the result as TeX with an accompanying PNG resource.

```sh
npm run examples -- page-background
inkstick render examples/page-background.json --format latex --output-dir output/gradient-tex
(cd output/gradient-tex && pdflatex -no-shell-escape page-background.tex)
```

For compact source, use the [page paint example](../examples/page-background.ink).

```plantuml
skinparam BackgroundColor #edf5ff/#d8ece0
class Parcel
```

The source separators `|`, `-`, `/`, and `\` select horizontal,
vertical, diagonal-down, and diagonal-up respectively. Each declaration
becomes an ordered page rule. The last matching skin rule paints the page,
and an explicit canonical `pageStyle.background` overrides the rules.
[PlantUML Choosing colors, Color gradient](https://plantuml.com/color)

The [stylesheet example](../examples/page-background-style.ink) uses
`<style>` and `</style>` on their own lines. Set `BackgroundColor`
in a `document` selector. Qualify it with a family scope such as
`sequenceDiagram` to paint only that family. The stylesheet and legacy
skin declarations follow their source order. Run
`npm run examples -- page-background-style` to see the selected paint.
[PlantUML Use styles with CSS](https://plantuml.com/style-evolution)

Builders accept the same canonical `pageStyle` option when constructing a
diagram. A literal page background also works when the output needs a
transparent canvas. The exported model retains the authored paint.
[SVG 2, §§14.2.2 and 14.2.4](https://www.w3.org/TR/SVG2/pservers.html#LinearGradients) · [CSS Color 4, §5.2](https://www.w3.org/TR/css-color-4/#hex-notation)

Set the surrounding logical space using [page margins](page-margins.md).
