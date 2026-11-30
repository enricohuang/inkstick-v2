# Classifier member links

An edge can receive on a measured row of a boxed classifier or ordinary
object. Set `fromMember`, `toMember`, or both to case-sensitive fragments
of the displayed names or signatures. The first visible match receives the
line at the center of its measured row, including wrapped rows.

```js
import { diagram, renderSvg } from '@inkstick/core';

const orders = diagram('class')
  .class('Order', 'Order', { attributes: [{ name: 'id', type: 'Integer' }] })
  .class('Invoice', 'Invoice', { attributes: [{ name: 'orderId', type: 'Integer' }] })
  .connect('Order', 'Invoice', 'directed-association', {
    fromMember: 'id',
    toMember: 'orderId',
    label: 'copies key',
  });

await renderSvg(orders);
```

If every matching row is hidden, the line attaches to the whole
classifier. A qualifier on an end receives the line at that end.
The `from` and `to` fields retain the existing UML endpoints, and
drawing XMI keeps those owner identities. Map entries use `fromEntry`
or `toEntry`.

Run `npm run examples -- member-relationship-receptions` for the
[JSON example](../examples/member-relationship-receptions.json).
[PlantUML Class, “Arrows from/to class members”](https://plantuml.com/class-diagram).

In compact source, use `Order::id --> Invoice::orderId`. Quote the
complete endpoint when it contains a signature, as in
`"Order::submit()" ..> "Invoice::record()"`. Use the source alias when
a declaration has one. A declared name that literally contains
`::` takes precedence over a row selection.

Selectors resolve after classifier bodies and outside member statements.
If none of the display rows match, compact source issues a warning at
the selector and attaches to the whole owner. Use dot-qualified owner
names for namespaces containing member relationships.

The member arrow can introduce an implicit class even when the source
has no earlier classifier declarations. A quoted display name with an
explicit alias introduces a separate inferred owner when used by itself.
Reference the alias to reach the rows of that declaration.

Run `npm run examples -- source-member-links` for the
[compact order and invoice example](../examples/source-member-links.ink).
