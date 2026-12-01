# Direct links across containers

Use `-right->`, `-left->`, `-up->`, or `-down->` on a relationship to
prefer a placement direction between elements in different containers.
The canonical JSON stores the preference in `edge.layout.direction`.
The measured layout retains the two endpoint identities and their
containing packages.

```sh
npm run examples -- cross-container-direction
node dist/cli.js compile examples/cross-container-direction.ink
```

The historical `!pragma horizontalLineBetweenDifferentPackageAllowed`
spelling emits a located compatibility warning. A source with or
without this switch uses the same placement constraints. The older
switch addressed Graphviz ranks spanning clusters.

[Runnable dispatch example](../examples/cross-container-direction.ink) ·
[PlantUML layout options](https://plantuml.com/layout-engines) · [Historical rank explanation](https://forum.plantuml.net/4418)
