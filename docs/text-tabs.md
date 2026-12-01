# Caption tab stops

Set `tabSize` on a canonical `TextStyle` to choose the number of
space advances between stops. Use a positive integer. The default is
eight. In JSON, write `\t` to place a horizontal tab inside a string.

Each row starts a new series of stops. Both renderers measure the
chosen face, including Creole spans and captured fonts, before
positioning the text after a tab. This setting applies to parts with
their own text style, such as a Classifier heading or a document caption.

```sh
npm run examples -- canonical-tab-stops
```

[Tabbed loading checklist](../examples/canonical-tab-stops.json) · [PlantUML display controls](https://plantuml.com/newline) · [CSS Text Level 3 §4.2](https://www.w3.org/TR/css-text-3/#tab-size-property)
