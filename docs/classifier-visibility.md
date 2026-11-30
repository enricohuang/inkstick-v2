# Classifier visibility

Use `+`, `-`, `#` or `~` before a Class, Interface, Enumeration,
or language classifier declaration in compact source. The symbols
represent public, private, protected and package visibility. Whitespace
between the symbol and the keyword is optional. An abstract Class may
use `abstract ClassName` or `abstract class ClassName`.

```plantuml
+class "Pickup desk" as Desk {
  - seal: Seal
  + recordPickup()
}
- abstract Manifest
#class Archive
~interface "Seal reader" as Reader
Desk --> Manifest : opens
Desk ..> Reader : reads
Manifest --> Archive : stores
```

Run `npm run examples -- source-classifier-visibility` to render the
[complete example](../examples/source-classifier-visibility.ink) with both
backends.

In JSON and builders, set `visibility` on the classifier node. Member
visibility is authored separately. The heading symbol participates in
measurement for both renderers. Names, aliases, and relationship
endpoints keep their original values. A plain reopening clears the
heading modifiers and keeps existing members.

Prefixes on compact circles and diamonds emit a warning and leave their
glyphs unchanged. Visibility on a `datatype` is an Inkstick extension.
A Class declaration inside an already selected Activity reads as action
text when it starts with a list marker.

[PlantUML Class visibility](https://plantuml.com/class-diagram#defining-visibility)
· [OMG UML 2.5.1 §7.8.24 VisibilityKind](https://www.omg.org/spec/UML/2.5.1/PDF)
