# Classifier box notation

Use `annotation`, `entity`, `exception`, `protocol`, `record`, `dataclass`,
`struct`, `metaclass` or `stereotype` as a compact declaration. The
resulting node records the value as `classifierNotation`. Annotation
and Protocol use Interface identity. The other declarations use Class
identity. A displayed Metaclass or Stereotype box alone applies no Profile.

The renderer derives a colored mark for each form. An explicit `spot`
overrides the mark. In a builder, use `diagram('class').classifier('protocol', id)`.
Views can use the `classifier-notation` selector to distinguish these
boxes while relationships continue to reference node IDs.

```sh
npm run examples -- classifier-notations classifier-notation-source
```

[Runnable compact example](../examples/classifier-notation-source.ink) · [PlantUML Class, Declarative element](https://plantuml.com/class-diagram#96f154df2bc1cb46) · [OMG UML 2.5.1 §§9.2 and 10.4](https://www.omg.org/spec/UML/2.5.1/PDF)
