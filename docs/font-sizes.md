# Class font sizes in compact source

`skinparam DefaultFontSize 23` sets the default size for Class names,
members, relationship captions and stereotype captions. The title,
header, footer, caption and legend keep their document text sizes.
You can also put `FontSize` inside a multiline `skinparam default` block.

Ordinary compact font sizes read the ASCII digits together and use 14
when there are no digits. The unqualified Class stereotype fallback
reads an unsigned integer and otherwise uses 12. In the example, `-23`
produces 23-pixel names, members and relationship captions and a
12-pixel stereotype. `DefaultFontSize<<Checked>>` affects ordinary text
on matching elements. A value of zero hides the affected glyphs while
retaining the model text.

Use an unsigned integer up to `2147483647` for the compact setting.
An oversized raw integer can fail as soon as a Class is declared.
Place its replacement before the Class declaration to avoid that error.

```sh
npm run examples -- class-default-font-size
```

[Runnable dispatch example](../examples/class-default-font-size.ink) · [PlantUML Skinparam, Font color, name and size](https://plantuml.com/skinparam)
