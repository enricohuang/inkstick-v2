# Resolve style rules in the SDK

Call `resolveStyle(diagram, subject, inline)` to resolve the current color
scheme and presentation subject. Choose the same target and identity you
want to inspect in the final diagram. Optional inherited targets supply
additional defaults. Fields in the inline style apply last.

Selectors can match kind, identity, stencil, UML stereotypes or
presentation classes. Shapes and their caption parts have separate
targets. Text properties merge independently, so an inline font size can
preserve the font color selected by a rule.

```sh
node examples/style-resolution.mjs
```

[Runnable style selection](../examples/style-resolution.mjs) · [PlantUML Style Evolution](https://plantuml.com/style-evolution)

## Capture a style receipt

Wrap a style query in `captureStyleTrace` to see the matched rules in
cascade order. Each receipt includes the original rule indices, subject
and color scheme. One capture retains up to 256 distinct contexts and
64 matches per context. Async calls get their own receipts.

```sh
node examples/style-trace.mjs
```

[Runnable style trace](../examples/style-trace.mjs)
