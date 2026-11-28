# Reuse values with return functions

A return function computes an expression for use in local variables,
conditions or diagram text. Define it with `!function NAME(PARAMETERS)`
and close the body with `!endfunction`. Use `!return EXPRESSION` to return
a value. For a single expression, put `!return` on the header line.

```sh
npm run build
node dist/cli.js preprocess examples/preprocess-functions.ink
node dist/cli.js compile examples/preprocess-functions.ink
```

The example formats two message labels with positional arguments and a
nested call. Write a tight call such as `$ticket("Route", 5)` in diagram
text. A return value keeps its preprocessing type, including JSON data
and exact JSON number spellings.

Each call binds its own parameters and local variables. A nested call can
read the shared globals and its own locals. Use `!local` to shadow a
global, or `!global` to write one explicitly. A plain assignment updates
a parameter or other existing local first. If no local has that name,
it updates an existing global or creates a new local.

A function body can use conditions, loops, logging and resource calls.
If execution reaches the end before a return, a diagnostic points to the
definition and its call site. Evaluation shares the instruction budget
and call depth limit with includes. Function definitions are available
after their declaration in the current document. Remove one with
`!undef NAME`.

[PlantUML Preprocessing, Return function and Local variables](https://plantuml.com/preprocessing)
