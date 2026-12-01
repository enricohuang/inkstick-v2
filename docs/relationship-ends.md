# Compact relationship end captions

Use the [structural link guide](structural-link-source.md) for runnable
examples of arrow captions, named styles, notes, and port addresses.

Put a quoted caption between the classifier name and its relationship arrow.
Use either end independently.

```plantuml
class Account
class Parcel
Account "1" --> "0..*" Parcel : registers
```

Association and Object link cardinalities use the selected UML version's
multiplicity rules. A caption such as `"owner"` is a display role. Dependencies,
Generalizations, and Realizations keep quoted numbers as roles. Reversing the
arrow swaps the canonical ends and their captions together. Source locations
follow the quotes through included files.
[PlantUML Class labels on relations](https://plantuml.com/class-diagram#4a705b44651caa59) ·
[UML 2.5.1 §§7.5 and 11.5](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
npm run examples -- relationship-ends
node dist/cli.js compile examples/relationship-ends.ink
```

The SVG renderers place the labels beside their measured route. Class catalogs
list both cardinalities on the relationship row.
[Association example](../examples/relationship-ends.ink) ·
[Class catalog walkthrough](html-catalogs.md)

## Paired display labels

For two labels on the same end, write a quoted primary caption followed
immediately by a slash and secondary caption. Quote the secondary caption
when it contains spaces. Use `""` for an empty secondary caption.

```plantuml
class Catalogue
class Entry
Catalogue "1"/catalogue --> "0..*"/"ordered entries" Entry
```

Class, Object, and Package source accept the pair as two display strings.
The canonical `sourceEndLabels` and `targetEndLabels` fields retain their
`primary` and `secondary` order. The renderer positions the two parts
on opposite sides of the route. Use `\n` inside a pair for a display line break.
[PlantUML role label to associations](https://plantuml.com/class-diagram#e7c09eecc1d616b2)

```sh
npm run examples -- relationship-paired-ends
```

[Paired caption example](../examples/relationship-paired-ends.ink)

## Captions after the colon

The relationship name may sit between two quoted end captions. Either
quoted end can appear on its own beside the name. A caption already
written beside the arrow takes precedence over this alternate spelling.

```plantuml
class Customer
class Booking
Customer --> Booking : "requester" reserves "reservation"
```

A whole name can also be enclosed in one or two quote pairs. Additional
pairs remain in the display text. The Sequence and State readers keep
their separate message and transition syntax.

```sh
npm run examples -- relationship-colon-labels
```

[Colon caption example](../examples/relationship-colon-labels.ink)

## Name-reading triangle

A separate `<` or `>` before or after the first caption row indicates
which way to read the relationship name. A marker may appear by itself.
In canonical JSON, `labelDirection: "source"` or `"target"` selects the
semantic end. The renderer fits the triangle beside the measured name,
following the nearby route segment. Association navigation and arrowheads
keep their own meaning. [PlantUML label on relations](https://plantuml.com/class-diagram#4a705b44651caa59)

```sh
npm run examples -- relationship-reading
```

[Name-reading example](../examples/relationship-reading.ink)
