# Third-party notices

## OMG UML

Generalization endpoint roles and notation follow the [OMG UML 2.5.1
specification](https://www.omg.org/spec/UML/2.5.1/About-UML), formal/17-12-05.
The relevant PDF sections are §9.2.3.2, §9.2.4.2, and §9.9.4.8. Sequence message endpoints and
heads follow §17.4.3.5 and §17.4.4.1.

## Kalam

Kalam Regular is copyright © 2014 Indian Type Foundry. It is used for
measurement and embedded in standalone SVG. Its full SIL Open Font License 1.1
and copyright notice accompany the [bundled font](assets/fonts/OFL.txt).

## Drawing dependencies

ELK provides the layered layout engine, fontkit supplies font metrics, and
Rough.js generates sketch strokes. The npm lockfile records the versions and
integrity of these unmodified dependencies.

## PlantUML syntax

The Class compiler independently implements declarations and plain relationship
spelling from the public [PlantUML Class diagram guide](https://plantuml.com/class-diagram),
especially the Declarative element and Relations between classes sections.
Its fixtures and parser are original.

The Sequence compiler independently implements a subset of basic arrows
and participant declarations described in the public
[PlantUML Sequence guide](https://plantuml.com/sequence-diagram).

## Rasterization

The unmodified [resvg-js](https://github.com/thx/resvg-js) package supplies SVG
rasterization. The lockfile pins it and its platform-specific binary packages.
