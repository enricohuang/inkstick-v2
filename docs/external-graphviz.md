# Verify an external Graphviz executable

Pass the literal path or program name of a local Graphviz installation to
`checkGraphviz`. The check runs the program's version query and a real
`dot -Tplain` layout of two boxes. `graphvizProcessIdentity` returns the
resolved invocation path, real path and executable hash.

```sh
node examples/check-external-graphviz.mjs /usr/bin/dot
```

The caller can set `timeoutMs`, `maxOutputBytes` and an optional `cacheKey`
for wrapper dependencies. `fallback: 'available'` tries the installed
`dot` and then bundled Graphviz if the requested executable is unavailable.
The runtime reports failures from an executable that it did start.

[Runnable check](../examples/check-external-graphviz.mjs) · [Graphviz command line](https://graphviz.org/doc/info/command.html) · [Graphviz plain output](https://graphviz.org/docs/outputs/plain/)
