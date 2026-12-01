# Font sizes in compact source

## Set Class caption sizes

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

## Size individual classifier captions

Use `ClassFontSize` for the classifier name and `ClassAttributeFontSize`
for the name, member rows and attached qualifier captions. The ordinary
caption declarations compete in source order. `ClassStereotypeFontSize`
styles the stereotype caption and takes priority over its global fallback
in either order. Append a qualifier such as `<<Verified>>` to scope a
setting to matching classifiers. Object captions have their own roles.

```sh
npm run examples -- class-role-font-sizes
```

[Runnable Class caption sizes](../examples/class-role-font-sizes.ink) · [PlantUML Class, Skinned stereotypes](https://plantuml.com/class-diagram)

## Set Object caption sizes

`DefaultFontSize` sets ordinary Object headings and slots, Map captions,
links and notes. The Object stereotype caption has the same unsigned
fallback as a Class stereotype. `ObjectFontSize` and
`ObjectAttributeFontSize` can replace the ordinary Object heading and
slot size. They follow the same source order as the global size.

```sh
npm run examples -- object-default-font-size
```

[Runnable Object caption sizes](../examples/object-default-font-size.ink) · [PlantUML Object, Map table](https://plantuml.com/object-diagram)

## Set Description and Package caption sizes

`DefaultFontSize` sets ordinary captions in Component, Deployment, Use
Case and Package source. The ordinary numeric size also supplies
Description and Package stereotype captions. A qualified
`DefaultFontSize<<Checked>>` affects the matching stencil name and its
stereotype. When a Class sheet mixes boxed classifiers and Description
stencils, each element uses the fallback for its own notation.

```sh
npm run examples -- description-default-font-size
```

[Runnable Deployment caption sizes](../examples/description-default-font-size.ink) · [PlantUML Deployment, Declaring element](https://plantuml.com/deployment-diagram)

## Set State caption sizes

`DefaultFontSize` applies to State names, description rows, ordinary
stereotype captions, notes and transition labels. The adjacent transition
caption uses the later of `ArrowFontSize` and `DefaultFontSize`. An
inline caption node takes its explicit `ArrowFontSize` in either order.
Document annotations keep their independent sizes.

```sh
npm run examples -- state-default-font-size
```

[Runnable State caption sizes](../examples/state-default-font-size.ink) · [PlantUML State, Edge Label Style](https://plantuml.com/state-diagram)

## Set Sequence caption sizes

`DefaultFontSize` sets the ordinary size for participants, stereotypes,
messages, notes, dividers, delays, participant boxes and nested interaction
frames. Role font settings compete in source order. A stereotype qualifier
such as `<<Checked>>` narrows the default to matching text. The document
title and the outer `mainframe` keep their own sizes.

```sh
npm run examples -- sequence-default-font-size
```

[Runnable Sequence caption sizes](../examples/sequence-default-font-size.ink) · [PlantUML Sequence, Mainframe](https://plantuml.com/sequence-diagram)

## Set Timing caption sizes

`DefaultFontSize` sizes track headings, signal labels, ruler text, notes,
messages and duration captions. A later `timeline` stylesheet rule can
choose its own size. Signal and note qualifiers use their authored case.
Document headings retain their own sizes.

```sh
npm run examples -- timing-default-font-size
```

[Runnable Timing caption sizes](../examples/timing-default-font-size.ink) · [PlantUML Timing, Messages, Constraint and Using notes](https://plantuml.com/timing-diagram)
