# Discover the local CLI

Run the queries against the installed executable. From a built checkout,
replace `inkstick` with `node dist/cli.js`.

```sh
inkstick version --json
inkstick about
inkstick types --json
inkstick versions --json
```

`version` reports the installed package and Node versions. `about` lists
the project attribution and notice files. The aliases `--version` and
`--author` select those same queries.

`types` prints the diagram family IDs. With `--json`, it includes each
graph family's node kinds, relationship kinds, and default direction.
Sequence reports chronological layout and Timing reports time-scale
layout. `versions` reports the supported UML editions and profiles.

For supported compact syntax, query `inkstick language --json` and
`inkstick keywords --json`. [Source language queries](source-language.md)

Use `inkstick sprite` to turn a local image into a compact declaration.
[Sprite walkthrough](local-sprite.md)
