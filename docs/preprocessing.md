# Prepare source from supplied modules

Use `preprocessText` or `preprocessTextAsync` to resolve passive source
fragments before compiling them. Pass a resolver explicitly. The in-memory
resolver snapshots module text and resolves relative names against the
including source ID. Expanded lines retain their physical locations and
the chain of include sites.

```sh
npm run build
node examples/preprocess-include.mjs
```

The SDK recognizes `!include`, `!includeurl`, `!include_once` and
`!include_many`. With the documented policy, `!include_once` conflicts with
a previous inclusion of the same module, and `!include_many` allows
repetition. Use `includeBehavior: 'plantuml-1.2026.8'` to request the
captured repeat behavior, which reports a compatibility warning.
Relative targets may resolve to a supplied URL-named module. Both the
preprocessor and the in-memory resolver operate on the supplied text.

Input, output, recursion depth and work budgets bound an expansion.
The failure result contains a diagnostic at the original source location
and the completed part of the expansion when available.
[PlantUML Preprocessing, Including files](https://plantuml.com/preprocessing)
