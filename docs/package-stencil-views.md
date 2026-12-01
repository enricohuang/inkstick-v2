# Package stencil views

A Package can use its usual tab or an alternate stencil. Set
`style.packageStyle` to `package`, `node`, `rectangle`, `folder`,
`frame`, `cloud`, `database`, or `card`. The selected drawing keeps
its UML Package identity, children, and Dependency ends.

```sh
npm run examples -- package-stencil-views
```

Use an inline style for an individual Package. A `node` selector can
share the same stencil across matching Packages. The SDK exports
`packageStyles` and the corresponding `PackageStyle` TypeScript type.

[Tool library Package views](../examples/package-stencil-views.json) · [OMG UML 2.5.1 §12.2.4 and Figure 12.5](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Class, Packages style](https://plantuml.com/class-diagram)

## Leave the Package frame out of the drawing

Set `style.packageFrame` to `false` to omit the Package frame and its
own caption. Child views remain visible. The measured child bounds
supply a virtual reception for dependencies. The Package also keeps
its identity and ownership in semantic XMI. Set `packageFrame: true`
inline to show a Package when a shared rule hides its frame.

```sh
npm run examples -- hidden-package-frame
```

[Tool loan with a hidden Package frame](../examples/hidden-package-frame.json)

## Set a compact Package stencil default

Put `skinparam packageStyle folder` before the first multiline
structural scope. A `skinparam package` block can set `Style folder`.
Every Package that uses the default then uses the captured stencil.
Inline empty blocks and implicitly created namespaces still use the last
setting when the source has no multiline structural scope.

```sh
npm run examples -- source-package-style-capture
```

[Capture a Package style before a multiline scope](../examples/source-package-style-capture.ink) · [PlantUML Class, Packages style](https://plantuml.com/class-diagram)

## Choose a stencil with a single label

A Package label such as `<<Folder>>` selects that stencil and hides
its own caption. The label remains in canonical JSON. With several
labels, each caption stays visible and the Package uses its default
stencil. A reopened Package can add a stencil choice and keep its
earlier ordinary stereotype caption.

```sh
npm run examples -- source-package-shape-labels
```

[Tool library stencil and label choices](../examples/source-package-shape-labels.ink) · [PlantUML Class, Packages style](https://plantuml.com/class-diagram)

## Hide compact Package frames

The legacy `artifact`, `storage` and `agent` values of `skinparam
packageStyle` hide the default Package frame. A single shape label can
choose a visible stencil for one Package. `<<Artifact>>`, `<<Storage>>`
and `<<Agent>>` select the ordinary visible Package tab.

The source reader reports a native rendering warning for an empty or
directly referenced hidden Package. The rendered example retains the
loan receipt, virtual owner bounds and dependency to the visible record.

```sh
npm run examples -- source-package-frame-suppression
```

[Hidden lending counter and visible inventory](../examples/source-package-frame-suppression.ink) · [PlantUML Class, Packages style](https://plantuml.com/class-diagram)

## Data and display selection

The [data and Package walkthrough](data-and-package-views.md) includes
runnable panel, row and visibility examples.

## Reopen an existing identity

A braced Package or Namespace can follow an earlier use of its alias.
The resulting scope keeps the owner's first heading and stable ID.
Later child declarations use it as their parent. Source classifiers and
data panels that become Packages release their former members and data.
A compatible existing structural scope retains its original silhouette.

```sh
npm run examples -- package-reopened-scope
node dist/cli.js compile examples/package-reopened-scope.ink
```

[Runnable review scope](../examples/package-reopened-scope.ink) ·
[PlantUML Package namespaces](https://plantuml.com/class-diagram) · [UML 2.5.1 §12.2.4](https://www.omg.org/spec/UML/2.5.1)

## Retain earlier connections

An `extends` clause can keep its triangle when one of its elements
becomes a Package. That triangle uses a drawing connection. A valid
`implements` clause uses a generic Realization when its Package endpoint
no longer meets the typed InterfaceRealization rules. If a Map becomes
a Package, its built-in row dependency connects to the whole Package and
reports the discarded row reception at its original source location.

```sh
npm run examples -- package-retained-connections
node dist/cli.js compile examples/package-retained-connections.ink
```

[Runnable package bindings](../examples/package-retained-connections.ink) ·
[PlantUML Class clauses](https://plantuml.com/class-diagram) · [PlantUML Map syntax](https://plantuml.com/object-diagram) ·
[UML 2.5.1 §§7.7.3.4 and 9.2.3.2](https://www.omg.org/spec/UML/2.5.1)
