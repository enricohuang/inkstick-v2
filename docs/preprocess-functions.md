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

## Use defaults, keywords and overloads

Put optional parameters at the end of a signature. A default is evaluated
only when the caller omits that argument. It can use globals and parameters
already bound in the same call.

Use the declared parameter name and an equals sign for a keyword argument,
such as `$handoff($item="Tray", $desk="Dispatch")`. Exact parameter spelling
includes the `$` when it appears in the declaration. Positional arguments
come before keywords. A call binds all arguments in parameter order, while
an explicitly supplied expression still reads the caller's variables.

When several signatures match, the shortest matching parameter list wins.
Another declaration with the same name and parameter count replaces that
signature. Other overloads stay available.

```sh
node dist/cli.js preprocess examples/preprocess-signatures.ink
node dist/cli.js compile examples/preprocess-signatures.ink
```

[PlantUML Preprocessing, Default argument value and Keyword arguments](https://plantuml.com/preprocessing)

## Protect a signature and check for a callable

Mark a declaration with `!final function` to prevent subsequent
replacement of the same parameter count. Other overloads remain available.
`!undef NAME` removes the callable and all its signatures.

Use `%function_exists(NAME)` to check whether a user function or supported
builtin is available before calling it. Names include their original
`$` or `%` prefix. `%variable_exists(NAME)` checks the variable scope
independently.

```sh
node dist/cli.js compile examples/preprocess-final-functions.ink
```

The per-arity rule was checked with PlantUML MIT 1.2026.8 using
`-preproc`. [PlantUML 1.2026.8 release](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8) ·
[PlantUML Preprocessing, %function_exists](https://plantuml.com/preprocessing)

## Invoke a function by its name

Use `%call_user_func(NAME, ARGS...)` when an expression selects which user
function to call. The arguments are first evaluated in the caller, then
bound as positional values. The selected function can still supply defaults
and choose the shortest matching overload.

Use `%set_variable_value(NAME, VALUE)` to write a global variable when its
name comes from an expression. It returns an empty string, and the assigned
value keeps its preprocessing type. `%get_variable_value(NAME)` reads the
visible variable. A local value with the same name still shadows the global.

```sh
node dist/cli.js preprocess examples/preprocess-indirect-functions.ink
node dist/cli.js compile examples/preprocess-indirect-functions.ink
```

[PlantUML Preprocessing, Dynamic invocation and %set_variable_value](https://plantuml.com/preprocessing)

## Pass unquoted text

Add `unquoted` before `function` to allow arguments such as `Review desk`
or `routes/dispatch.ink`. Quoted values, variable references and valid
expressions keep their types. A path whose first name is unbound keeps
its authored punctuation. Embedded variables and recognized calls expand
within a multiword argument.

The selected signature decides whether it can take unquoted text. A
different overload can require ordinary expressions. Combine `unquoted`
and `final` when both rules apply.

```sh
node dist/cli.js preprocess examples/preprocess-unquoted-functions.ink
node dist/cli.js compile examples/preprocess-unquoted-functions.ink
```

[PlantUML Preprocessing, Unquoted procedure or function](https://plantuml.com/preprocessing)
