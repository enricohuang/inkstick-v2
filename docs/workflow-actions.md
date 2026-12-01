# Signal, event, and object nodes

Activity and Interaction Overview actions can select an explicit
`actionType`. Use `send-signal` for the convex send glyph,
`accept-event` for the concave accept glyph, and
`accept-time-event` for the hourglass. The hourglass keeps its
caption above the visible symbol, with arrow endpoints on the symbol.

An `object-node` can use `objectNodeNotation: "signal"` to show
its signal view. Connections to an ObjectNode use `object-flow`.
The notation and caption can describe data, and typed Signal, Event,
or Trigger references belong in the native UML model.

```js
import { diagram, renderSvg } from '@inkstick/core';

const receipt = diagram('activity')
  .action('accept', 'Accept delivery', { actionType: 'accept-event' })
  .objectNode('record', 'receipt: Delivery', { objectNodeNotation: 'signal' })
  .action('wait', 'Wait for sign-off', { actionType: 'accept-time-event' })
  .connect('accept', 'record', 'object-flow')
  .connect('record', 'wait', 'object-flow');

await renderSvg(receipt);
```

Run `npm run examples -- workflow-signal-actions` for
[signal delivery with an object flow and a timed action](../examples/workflow-signal-actions.json).

Use `headerTextStyle` or a `node-header` style rule to choose the
action caption font. The same measured rows size the action, reserve
the caption band above a time event, and supply the visible text.
ControlFlow guards use their own edge-caption rules.

```sh
npm run examples -- workflow-action-typography
```

[Styled release and time-event captions](../examples/workflow-action-typography.json)

## Workflow stencils

Use `activityShape` on an Activity or Interaction Overview action or a
Flowchart process. The catalogue includes `input`, `output`,
`procedure`, `load`, `save`, `continuous`, `task`, `trigger`,
`object`, `object-signal`, `accept-event`, `time-event`,
`send-signal`, `octagon`, and `icon`. These values choose drawing
geometry. Use the separate `actionType` field when a UML 2 action
specialization supplies the notation.

The `continuous` stencil uses two open chevrons and the `icon`
stencil displays its caption without a frame. Run
`npm run examples -- workflow-stencil-palette` for a
[workflow with several stencils and an icon](../examples/workflow-stencil-palette.json).

## Compact action suffixes

Put the stereotype after the terminating semicolon, including on a
multiline action's final row. Activity uses `<<sendSignal>>`,
`<<acceptEvent>>`, `<<timeEvent>>`, `<<object>>`, and
`<<objectSignal>>` for typed shapes. Flowchart uses the same suffixes
for presentation. The first recognized stencil wins, and a later
literal color replaces an earlier background color. A two-stop background
uses the shared gradient syntax, such as `<<#red/blue>>`.

Run `npm run examples -- source-workflow-action-shapes` to render
[a compact signal, ObjectNode, and time event](../examples/source-workflow-action-shapes.ink).

A lone `<<icon>>` after a semicolon removes the box and displays the
measured caption. The word is case insensitive and tight inside its
delimiters. A mixed suffix keeps the ordinary shape. Run
`npm run examples -- source-icon-workflow-action` for
[an icon-only action with two real flow connections](../examples/source-icon-workflow-action.ink).

## Dash and star action lists

Start each row with `-` or `*` to create a separate action. More
stars are caption bullets. Semicolons and remaining dashes are
caption text. Trailing stereotypes and colors can style a row.
Named stencil suffixes on list actions remain metadata, and a lone
tight `<<icon>>` still selects the icon-only view.

Run `npm run examples -- source-workflow-list-actions` for
[a list using a caption bullet, a fill and an icon](../examples/source-workflow-list-actions.ink).

[PlantUML Activity, SDL and UML shapes](https://plantuml.com/activity-diagram-beta) ·
[OMG UML 2.5.1 §§15.4.4.1, 16.3.4.3, and 16.10.4](https://www.omg.org/spec/UML/2.5.1/PDF)

## Notes on workflow stencils

A callout follows the visible outline of a concave, sloped or open
stencil. Timer notes use a routed leader to reach the hourglass below
its caption. Attach the note by the action ID in JSON, or place
`note left` or `note right` after the instruction in compact source.

Run `npm run examples -- source-workflow-stencil-notes`.
[Signal, save and timer notes](../examples/source-workflow-stencil-notes.ink) · [PlantUML Activity shapes](https://plantuml.com/activity-diagram-beta#72b61284e9743f76)
