# Member kind overrides in compact source

Add lowercase `{field}` to display a member with a field glyph or
`{method}` to display it with a method glyph. When both appear on a
row, the method glyph takes precedence. The caption keeps its written
parentheses. An Enumeration keeps its original literal row and stores
the display decisions in `bodyPresentations`.

`{FIELD}` and `{Method}` disappear from the displayed caption and
leave the usual parentheses-based role in effect. Inkstick reports
their physical source positions and suggests lowercase markers.
Typography modifiers such as `{STATIC}` and `{Abstract}` accept
either case. A row containing only recognized modifiers produces a
warning and leaves the member list unchanged.

```plantuml
class Station {
  {field} +onReceipt()
  {method} -prepare
}
```

An Object keeps these rows as slots. The method caption of
`{method} -manifest` also participates in the field visibility
filter because the authored caption has no parentheses. Both
selectors also match `{field}{method} -accept()`. The [dispatch
slot example](../examples/compact-member-kind-overrides.ink) uses a
private field filter to show these two cases alongside an ordinary
method-shaped slot.

Inkstick keeps `flush()` visible in this example. PlantUML 1.2026.8
draws only the Object heading for this particular filter.
[PlantUML 1.2026.8 release](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)

```sh
npm run examples -- compact-member-kind-overrides
```

## Literal visibility marks

Begin a member with `\#`, `\~`, `\+` or `\-` to keep the sign in its
caption. Inkstick records the escape position and sets the canonical
`literalPrefix` flag. The same boolean protects a leading sign in
a builder's member name, explicit display caption, body presentation,
or literal row presentation. A solitary sign after a modifier, such
as `+{method}`, also stays visible as a caption.

```sh
npm run examples -- member-literal-visibility
```

[Dispatch register example](../examples/member-literal-visibility.ink)

Inkstick displays the decoded captions. PlantUML 1.2026.8 also displays
the backslashes before `#ledger` and `+submit()` in this example.

## Typography for literal rows

`textStyle` is part of the shared member presentation. Set it in
`bodyPresentations` or inside a literal compartment row's
`presentation`. Both renderers measure and draw the selected face.
An existing `bodyTextStyles` entry or direct literal-row `textStyle`
takes precedence for the same row.

```sh
npm run examples -- literal-member-typography
```

[Inspection registers example](../examples/literal-member-typography.json)

[PlantUML Class, Defining fields and methods](https://plantuml.com/class-diagram) ·
[PlantUML Object, Adding fields](https://plantuml.com/object-diagram) ·
[OMG UML 2.5.1 §§9.2.4.1 and 9.9.20](https://www.omg.org/spec/UML/2.5.1/PDF)
