# Balanced compact-interface captions

Set `layoutOptions.balanceInterfaceLabels: true` or call
`.balanceInterfaceLabels()` before building. The layout reserves space
above a circle or socket to balance its measured caption below. The
caption keeps its gap from the glyph, and relationship ends follow the
same glyph center. Set the option to `false` to use the ordinary
asymmetric footprint.

Run `npm run examples -- balanced-interface-captions` for the
[catalog and warehouse example](../examples/balanced-interface-captions.json).
Both renderers measure glyph clearance and captions with their bundled
fonts. Model IDs, relation directions, and element ownership stay intact.

[PlantUML Component, Interfaces](https://plantuml.com/component-diagram) ·
[PlantUML issue 1460](https://github.com/plantuml/plantuml/issues/1460) ·
[OMG UML 2.5.1 §10.4.4](https://www.omg.org/spec/UML/2.5.1/PDF)
