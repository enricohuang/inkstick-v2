# Timing note styles

In compact Timing source, add `<<review>>` after the track name in
`note top of Valve <<review>> : Confirm the gauge`. Select that
class through `timingDiagram { note { .review { ... } } }`. A
trimmed qualifier names one style even when it contains spaces or
commas. For a multiline note, put the body on the next line and close
it with `end note`. The note keeps the current Timing coordinate.

Use a `note` style rule or canonical `style` to set paint. The
compact Timing note header accepts a class and a caption.
Run `npm run examples -- timing-note-source-classes`.

[Compact example](../examples/timing-note-source-classes.ink) · [PlantUML Timing, Using notes](https://plantuml.com/timing-diagram#using-notes)

A Timing note identifies its signal with `track` and attaches at `at`.
Set `position` to `top` or `bottom` to place the callout around that signal.
The default `folded` shape draws a paper outline. Use `plain` for a caption
with only its attachment line.

1. Open `examples/timing-note-styles.json` and find the note at time `12`.
2. Run `npm run examples -- timing-note-styles` to render the chart in both styles.
3. Change `notes[0].style.text.size` and render again. The note band grows with the caption while the anchor stays at time `12`.

Use `style.background`, `style.color` and `style.width` to paint a folded
note. Use `style.text` to change either shape's lettering. A rule with
`selector.target: "note"` and `selector.diagram: "timing"` sets shared
defaults. List a name in `styleClasses` and use `selector.stereotype`
to qualify the rule. Inline styles override matched fields individually.

The `diagram('timing').note(...)` builder accepts these same fields.
An optional `link` opens a destination from the complete callout.
[Runnable example](../examples/timing-note-styles.json) · [PlantUML Timing notes](https://plantuml.com/timing-diagram#using-notes) · [PlantUML stylesheet selectors](https://plantuml.com/style-evolution)
