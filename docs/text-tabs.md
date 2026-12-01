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

Quoted structural headings also accept `\t`, `\n`, `\l` and `\r`.
The first two give a tab or another row. The final alignment control
sets the heading’s text alignment where the stencil supports it.
Use the original quoted spelling when a relationship refers to an
unaliased name.

[Tabbed loading checklist](../examples/canonical-tab-stops.json) · [PlantUML display controls](https://plantuml.com/newline) · [CSS Text Level 3 §4.2](https://www.w3.org/TR/css-text-3/#tab-size-property)

In compact source, `skinparam tabSize 4` sets stops on boxed
Classifier headings and rows and on Timing track names. Write `\t`
or `%tab()` inside a member row. The last global value applies.
The native range `1` through `6` selects custom stops. Other admitted
values use eight stops and report the fallback. CSS and qualified
settings report their source location and keep the current stops.

```sh
npm run examples -- source-tab-stops
```

[Compact tabbed loading checklist](../examples/source-tab-stops.ink)
