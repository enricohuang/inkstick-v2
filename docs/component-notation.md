# Component notation

Set `style.componentStyle` on a Component, or in a matching `node` or
`element` rule. `uml1` shows two protruding tabs, `uml2` shows the
small Component icon, and `rectangle` shows a plain box. `uml2` is the
default. An inline setting wins over a matching rule.

The choice controls the measured contour and where connectors meet it.
The Component identity, its Ports and its relationship ends keep their
canonical definitions. The active UML edition is unchanged.

```sh
npm run examples -- component-style-rules
```

In compact source, use `skinparam componentStyle uml1`, `uml2` or
`rectangle` before the first Component declaration or reference.

[Records service example](../examples/component-style-rules.json) · [PlantUML Component styles](https://plantuml.com/component-diagram) · [OMG UML 2.5.1 §11.6.4](https://www.omg.org/spec/UML/2.5.1/PDF)

## Label compact Components

Put a stereotype group after the Component's name or alias. Both
`component "Voucher service" as Voucher <<Verified>>` and
`[Persistence] as Feed <<Record>>` keep the alias as the relationship
endpoint. Several consecutive groups retain their authored order.
Qualified caption styles can select these labels.

```sh
npm run examples -- component-source-stereotypes
```

[Runnable Component stereotypes](../examples/component-source-stereotypes.ink) · [PlantUML Component, Components and Individual colors](https://plantuml.com/component-diagram)
