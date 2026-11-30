import { basename, dirname } from 'node:path';
import { JsonReadError } from '../json-reader.js';
import { ExpressionFailure } from './expression-failure.js';
import { sourceInteger as integer } from './integers.js';
import { boundedSourceJson, displayValue, jsonObject, JsonInteger, JsonNumber, JsonString, parseSourceJson, readSourceJson, type SourceValue } from './json-values.js';
import { isRuntimeFunction, type PreprocessRuntime } from './runtime.js';
import { scalarBuiltins } from './scalar-builtins.js';
import { scanCallArguments, type AuthoredArgument } from './call-arguments.js';
import type { BoundSourceFunction, SourceCallArgument, SourceCallIssue, SourceResourceContext, SourceWork } from './types.js';

export { ExpressionFailure } from './expression-failure.js';

type Operator = '||' | '&&' | '==' | '!=' | '<' | '<=' | '>' | '>=' | '+' | '-' | '*' | '/' | '%';

interface ScalarArgument { name?: string; value: ScalarNode }
type ScalarNode =
  | { kind: 'literal'; at: number; value: SourceValue; json?: boolean }
  | { kind: 'name'; at: number; value: string }
  | { kind: 'call'; at: number; name: string; args: ScalarArgument[] }
  | { kind: 'authoredCall'; at: number; name: string; args: AuthoredArgument[]; depth: number }
  | { kind: 'access'; at: number; source: ScalarNode; key: ScalarNode; suffix: string }
  | { kind: 'unary'; at: number; operator: '+' | '-' | '!'; value: ScalarNode }
  | { kind: 'binary'; at: number; operator: Operator; left: ScalarNode; right: ScalarNode };

const precedence: Record<Operator, number> = {
  '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '<=': 4, '>': 4, '>=': 4,
  '+': 5, '-': 5, '*': 6, '/': 6, '%': 6,
};

export function truth(value: SourceValue): boolean {
  if (value instanceof JsonInteger) return value.value !== 0;
  if (value instanceof JsonString) return value.text.length !== 0;
  return typeof value === 'number' ? value !== 0
    : typeof value === 'string' ? value.length !== 0 : value !== null && value !== false;
}

const sourceFunctions: Readonly<Record<string, number>> = {
  '%true': 0, '%false': 0, '%not': 1, '%variable_exists': 1, '%function_exists': 1, '%str2json': 1, '%boolval': 1, '%get_variable_value': 1,
  '%file_exists': 1, '%load_json': 1, '%filename': 0, '%dirpath': 0,
  '%get_all_theme': 0, '%get_all_stdlib': 1,
};

const reflectedFunctions = new Set(['%call_user_func', '%invoke_procedure', '%set_variable_value']);
export const sourceFunctionNames = [...Object.keys(sourceFunctions), ...reflectedFunctions, ...scalarBuiltins.keys()];
export const isSourceFunction = (name: string): boolean =>
  isRuntimeFunction(name) || Object.hasOwn(sourceFunctions, name) || reflectedFunctions.has(name) || scalarBuiltins.has(name);

function arithmeticInteger(value: SourceValue): number | undefined {
  if (typeof value === 'number') return value;
  return value instanceof JsonInteger ? value.value : undefined;
}

function binary(op: Operator, left: SourceValue, right: SourceValue, offset: number): SourceValue {
  if (op === '&&' || op === '||') return Number(op === '&&' ? truth(left) && truth(right) : truth(left) || truth(right));
  if (op === '+' && (typeof left !== 'number' || typeof right !== 'number')) {
    const prefix = displayValue(left), suffix = displayValue(right);
    if (prefix.length + suffix.length > 200_000)
      throw new ExpressionFailure('Expression string exceeds 200000 characters.', offset, true);
    return prefix + suffix;
  }
  const first = arithmeticInteger(left), second = arithmeticInteger(right);
  if (precedence[op] <= 4) {
    const numeric = !(left instanceof JsonNumber || right instanceof JsonNumber) &&
      (first !== undefined || second !== undefined);
    const a = numeric ? Number(left) : displayValue(left), b = numeric ? Number(right) : displayValue(right);
    switch (op) {
      case '==': return Number(a === b);
      case '!=': return Number(a !== b);
      case '<': return Number(a < b);
      case '<=': return Number(a <= b);
      case '>': return Number(a > b);
      case '>=': return Number(a >= b);
    }
  }
  if ((left instanceof JsonNumber || right instanceof JsonNumber) && ['-', '*', '/'].includes(op)) {
    const output = displayValue(left) + (op === '-' ? '' : op) + displayValue(right);
    if (output.length > 200_000) throw new ExpressionFailure('Expression string exceeds 200000 characters.', offset, true);
    return output;
  }
  if (first === undefined || second === undefined)
    throw new ExpressionFailure('Arithmetic requires integer operands.', offset);
  if ((op === '/' || op === '%') && second === 0) throw new ExpressionFailure('Division by zero.', offset);
  return integer(op === '+' ? first + second : op === '-' ? first - second : op === '*' ? first * second
    : op === '/' ? Math.trunc(first / second) : first % second, offset);
}

type Lookup = (name: string) => SourceValue | undefined;

function* evaluateSourceExpression(
  source: string, lookup: Lookup, step: () => void, runtime: PreprocessRuntime,
  context: SourceResourceContext, defined: (name: string) => boolean, inline: boolean,
): SourceWork<{ value: SourceValue; end: number }> {
  let cursor = 0, operators = 0;
  const space = () => { while (cursor < source.length && /\s/.test(source[cursor]!)) cursor++; };
  const primary = (depth: number): ScalarNode => {
    space();
    const start = cursor, first = source[cursor];
    if (first === '!' || first === '-' || first === '+') {
      cursor++;
      return { kind: 'unary', at: start, operator: first, value: expression(7, depth + 1) };
    }
    if (first === '(') {
      cursor++;
      const value = expression(0, depth + 1);
      space();
      if (source[cursor++] !== ')') throw new ExpressionFailure('Expected ).', cursor - 1);
      return value;
    }
    if (first === '{' || first === '[') {
      try {
        const parsed = readSourceJson(source, cursor);
        cursor = parsed.end;
        return { kind: 'literal', at: start, value: parsed.value, json: true };
      } catch (error) {
        if (!(error instanceof JsonReadError)) throw error;
        throw new ExpressionFailure(error.message, error.offset, error.workLimit);
      }
    }
    if (first === '"' || first === "'") {
      cursor++;
      let value = '';
      while (cursor < source.length) {
        const char = source[cursor++]!;
        if (char === first) return { kind: 'literal', at: start, value };
        if (char === '\\' && cursor < source.length) {
          const next = source[cursor++]!;
          value += next === first ? next : '\\' + next;
        } else {
          value += char;
        }
      }
      throw new ExpressionFailure('Unclosed expression string.', start);
    }
    const number = /^\d+/.exec(source.slice(cursor))?.[0];
    if (number) {
      cursor += number.length;
      return { kind: 'literal', at: start, value: Number(number) };
    }
    const name = /^[\$%]?[A-Za-z_]\w*/.exec(source.slice(cursor))?.[0];
    if (!name) throw new ExpressionFailure('Expected a value, variable or function call.', start);
    cursor += name.length;
    const endName = cursor;
    space();
    if (source[cursor] !== '(') {
      cursor = endName;
      return { kind: 'name', at: start, value: name };
    }
    if (context.hasUnquotedFunction(name)) {
      const written = scanCallArguments(source, cursor);
      cursor = written.end;
      return { kind: 'authoredCall', at: start, name, args: written.args, depth };
    }
    cursor++;
    space();
    const args: ScalarArgument[] = [];
    if (source[cursor] !== ')') {
      for (;;) {
        space();
        if (args.length >= 64) throw new ExpressionFailure('Call exceeds 64 arguments.', cursor, true);
        if (source[cursor] === ',' || source[cursor] === ')')
          throw new ExpressionFailure('Expected an argument.', cursor);
        const keyword = /^(\$?[A-Za-z_]\w*)\s*=(?!=)\s*/.exec(source.slice(cursor));
        if (keyword) cursor += keyword[0].length;
        args.push({ ...(keyword && { name: keyword[1] }), value: expression(0, depth + 1) });
        space();
        if (source[cursor] !== ',') break;
        cursor++;
      }
    }
    if (source[cursor++] !== ')') throw new ExpressionFailure('Expected ).', cursor - 1);
    return { kind: 'call', at: start, name, args };
  };

  function atom(depth: number): ScalarNode {
    if (depth > 40) throw new ExpressionFailure('Expression nesting exceeds 40 levels.', cursor, true);
    let node = primary(depth);
    if (node.kind === 'unary') return node;
    // PlantUML JSON data documents dot properties and bracket indexes.
    // Inline references end when separated from the following source token.
    // https://plantuml.com/preprocessing-json
    for (;;) {
      const before = cursor;
      if (inline && /\s/.test(source[cursor] ?? '')) return node;
      space();
      const at = cursor;
      let key: ScalarNode;
      if (source[cursor] === '.') {
        cursor++;
        const property = /^[A-Za-z_]\w*/.exec(source.slice(cursor))?.[0];
        if (!property) throw new ExpressionFailure('Expected a JSON property name.', cursor);
        cursor += property.length;
        key = { kind: 'literal', at, value: property };
      } else if (source[cursor] === '[') {
        cursor++;
        key = expression(0, depth + 1);
        space();
        if (source[cursor++] !== ']') throw new ExpressionFailure('Expected ].', cursor - 1);
      } else {
        cursor = before;
        return node;
      }
      node = { kind: 'access', at, source: node, key, suffix: source.slice(before, cursor) };
    }
  }

  function expression(minimum: number, depth: number): ScalarNode {
    if (depth > 40) throw new ExpressionFailure('Expression nesting exceeds 40 levels.', cursor, true);
    let left = atom(depth);
    for (;;) {
      space();
      const operator = /^(\|\||&&|==|!=|<=|>=|[+\-*/%<>])/.exec(source.slice(cursor))?.[0] as Operator | undefined;
      if (!operator || precedence[operator] < minimum) return left;
      const at = cursor;
      cursor += operator.length;
      if (++operators > 500) throw new ExpressionFailure('Expression exceeds 500 operators.', at, true);
      const right = expression(precedence[operator] + 1, depth + 1);
      left = { kind: 'binary', operator, at, left, right };
    }
  }

  function* evaluateArguments(args: ScalarArgument[]): SourceWork<SourceValue[]> {
    const values: SourceValue[] = [];
    for (const argument of args) values.push(yield* evaluate(argument.value));
    return values;
  }

  function* callUserFunction(name: string, args: readonly SourceCallArgument[], at: number, indirect = false): SourceWork<SourceValue> {
    return yield* executeBound(context.bindFunction(name, args, at, indirect), at);
  }

  function* executeBound(call: BoundSourceFunction | SourceCallIssue, at: number): SourceWork<SourceValue> {
    if (typeof call !== 'function') throw new ExpressionFailure(call.message, at, false, call.hint);
    return yield* call();
  }

  const positionalValues = (values: SourceValue[]): SourceCallArgument[] =>
    values.map(value => ({ read: function* () { return value; } }));

  /** Only the selected unquoted signature permits display text. Try
   * expression syntax first so numbers, variables and JSON stay typed.
   * A path with an unbound first name keeps its authored punctuation.
   * PlantUML Preprocessing, “Unquoted procedure or function”.
   * https://plantuml.com/preprocessing */
  function* authoredValue(arg: AuthoredArgument, unquoted: boolean, depth: number): SourceWork<SourceValue> {
    const path = /^([A-Za-z_]\w*)(?:[.\/-][\w.\/-]+)+$/.exec(arg.text);
    if (unquoted && path && lookup(path[1]!) === undefined)
      return yield* context.expandArgument(arg.start, arg.start + arg.text.length);
    const previous = cursor;
    let parsed: ScalarNode | undefined;
    try {
      cursor = arg.start;
      parsed = expression(0, depth + 1);
      space();
      if (cursor !== arg.end) throw new ExpressionFailure('Unexpected expression token.', cursor);
    } catch (error) {
      if (!(error instanceof ExpressionFailure) || !unquoted || error.limit) throw error;
      parsed = undefined;
    } finally {
      cursor = previous;
    }
    return parsed ? yield* evaluate(parsed) : yield* context.expandArgument(arg.start, arg.start + arg.text.length);
  }

  function* evaluate(node: ScalarNode): SourceWork<SourceValue> {
    step();
    switch (node.kind) {
      case 'name': {
        const value = lookup(node.value);
        return value === undefined ? node.value : value;
      }
      case 'authoredCall': {
        const { name, at, args, depth } = node;
        if (!context.hasFunction(name))
          throw new ExpressionFailure(`Preprocessing function ${name} is not implemented or defined.`, at, true);
        return yield* callUserFunction(name, args.map(argument => ({
          name: argument.name, read: unquoted => authoredValue(argument, unquoted, depth),
        })), at);
      }
      case 'call': {
        const { name, args, at } = node;
        if (isSourceFunction(name) && args.some(argument => argument.name !== undefined))
          throw new ExpressionFailure('Builtin calls do not take keyword arguments.', at);
        if (isRuntimeFunction(name)) return runtime.evaluate(name, yield* evaluateArguments(args), at);
        const scalar = scalarBuiltins.get(name);
        if (scalar) {
          const count = scalar.argumentCount;
          const [minimum, maximum] = typeof count === 'number' ? [count, count] : count;
          if (args.length < minimum || args.length > maximum)
            throw new ExpressionFailure(`Invalid argument count for ${name}.`, at);
          return scalar.apply(yield* evaluateArguments(args), at);
        }
        // PlantUML Preprocessing, “Dynamic invocation” and “Builtin
        // functions”. Dynamic invocation receives values that have already
        // been computed in the caller, then uses the normal signature binder.
        // https://plantuml.com/preprocessing
        if (name === '%call_user_func') {
          const [target, ...values] = yield* evaluateArguments(args);
          return yield* callUserFunction(target === undefined ? '' : displayValue(target),
            positionalValues(values), at, true);
        }
        if (name === '%invoke_procedure') {
          const [target, ...values] = yield* evaluateArguments(args);
          // Only the outer call of a source row or inline splice can emit.
          // PlantUML Preprocessing, “Dynamic invocation”.
          // https://plantuml.com/preprocessing
          if (!context.bindIndirectProcedure || at !== 0)
            throw new ExpressionFailure('A procedure invocation cannot be used as an expression value.', at, false,
              'Invoke it in source text; use !function with !return for an expression value.');
          if (target === undefined) throw new ExpressionFailure('Expected a procedure name.', at);
          return yield* executeBound(context.bindIndirectProcedure(displayValue(target), positionalValues(values)), at);
        }
        if (name === '%set_variable_value') {
          const values = yield* evaluateArguments(args);
          if (values.length !== 2) throw new ExpressionFailure(`Invalid argument count for ${name}.`, at);
          try {
            context.setGlobal(displayValue(values[0]!), values[1]!);
          } catch (error) {
            if (!(error instanceof ExpressionFailure)) throw error;
            throw new ExpressionFailure(error.message, at, error.limit, error.hint);
          }
          return '';
        }
        if (!isSourceFunction(name)) {
          if (!context.hasFunction(name))
            throw new ExpressionFailure(`Preprocessing function ${name} is not implemented or defined.`, at, true);
          return yield* callUserFunction(name, args.map(argument => ({
            name: argument.name,
            read: () => evaluate(argument.value),
          })), at);
        }
        if (args.length !== sourceFunctions[name] && !(name === '%get_all_stdlib' && args.length === 0))
          throw new ExpressionFailure(`Invalid argument count for ${name}.`, at);
        const value = args[0] && (yield* evaluate(args[0].value));
        // PlantUML Preprocessing, “Builtin functions”. Library details
        // are selected by argument presence. Return ordinary JSON values
        // so callers can iterate names or access metadata as data.
        // https://plantuml.com/preprocessing
        if (name === '%get_all_theme') return [...(context.catalog?.themeNames ?? [])];
        if (name === '%get_all_stdlib') {
          const libraries = Object.entries(context.catalog?.standardLibraries ?? {});
          return args.length ? jsonObject(libraries.map(([key, { name, version, source }]) =>
            [key, jsonObject([['name', name], ['version', version], ['source', source]])]))
            : libraries.map(([key]) => key);
        }
        // PlantUML Preprocessing, “Builtin functions”, %filename and
        // %dirpath. The physical module ID survives wrapper selection and
        // redirects. Split that identity without consulting the process.
        // https://plantuml.com/preprocessing
        if (name === '%filename' || name === '%dirpath') {
          if (!context.file) return '';
          return name === '%filename' ? basename(context.file) : dirname(context.file);
        }
        // PlantUML Preprocessing, “Builtin functions”, %file_exists.
        // Query the supplied resource capability once in expression order.
        // This also permits HTTP using the explicit SDK or CLI resolver.
        // https://plantuml.com/preprocessing
        if (name === '%file_exists') return Number(Boolean(yield* context.read(displayValue(value!))));
        // PlantUML Preprocessing JSON, “Loading data”. The resolver
        // supplies text, and the same ordered JSON reader keeps number
        // tokens and duplicate entries intact through the expression.
        // https://plantuml.com/preprocessing-json
        if (name === '%load_json') {
          const resource = (yield* context.read(displayValue(value!), true))!;
          try {
            return boundedSourceJson(parseSourceJson(resource.source), at);
          } catch (error) {
            if (!(error instanceof JsonReadError)) throw error;
            throw new ExpressionFailure(error.workLimit ? error.message : 'Included data is not valid JSON.', at, error.workLimit);
          }
        }
        if (name === '%str2json') {
          try {
            return parseSourceJson(displayValue(value!));
          } catch (error) {
            if (!(error instanceof JsonReadError)) throw error;
            throw new ExpressionFailure(error.message, at, error.workLimit);
          }
        }
        if (name === '%boolval') {
          const text = displayValue(value!).toLowerCase();
          if (text === 'true' || text === '1') return 1;
          if (text === 'false' || text === '0') return 0;
          throw new ExpressionFailure('Cannot convert this value to a preprocessing boolean.', at, false,
            'Use true, false, zero or one; %boolval is a conversion, while conditions use their separate truth policy.');
        }
        if (name === '%get_variable_value') {
          const found = lookup(displayValue(value!));
          return found === undefined ? '' : found;
        }
        if (name === '%variable_exists') return Number(defined(displayValue(value!)));
        // PlantUML Preprocessing, “Builtin functions”, %function_exists.
        // A defined variable does not make its spelling a callable name.
        // https://plantuml.com/preprocessing
        if (name === '%function_exists') {
          const callable = displayValue(value!);
          return Number(context.hasFunction(callable) || isSourceFunction(callable));
        }
        if (name === '%not') return Number(!truth(value!));
        return Number(name === '%true');
      }
      case 'literal':
        return typeof node.value === 'number' && !node.json ? integer(node.value, node.at) : node.value;
      case 'access': {
        const value = yield* evaluate(node.source), key = yield* evaluate(node.key);
        if (value instanceof JsonNumber) return value.spelling + node.suffix;
        if (value === null || typeof value !== 'object' || value instanceof JsonString || value instanceof JsonInteger)
          throw new ExpressionFailure('Property access requires JSON data.', node.at);
        let property = displayValue(key);
        if (key instanceof JsonNumber && Array.isArray(value)) {
          if (!/^-?\d+$/.test(property)) throw new ExpressionFailure('Expected a signed integer string.', node.key.at);
          property = String(integer(Number(property), node.key.at));
        }
        if (!Object.hasOwn(value, property)) return '';
        const member = (value as Record<string, SourceValue>)[property]!;
        return member instanceof JsonString ? member.text : member;
      }
      case 'unary': {
        const { operator, value, at } = node;
        if (operator === '-' && value.kind === 'literal' && typeof value.value === 'number')
          return integer(-value.value, at);
        const evaluated = yield* evaluate(value);
        if (evaluated instanceof JsonNumber)
          throw new ExpressionFailure('Unary operators require preprocessing integers.', at);
        if (operator === '!') return Number(!truth(evaluated));
        const operand = arithmeticInteger(evaluated);
        if (operand === undefined) throw new ExpressionFailure('Arithmetic requires integer operands.', at);
        return integer(operator === '-' ? -operand : operand, at);
      }
      case 'binary': {
        // Even logical operators evaluate both operands from left to
        // right. Suspension must preserve this order and the random stream.
        const left = yield* evaluate(node.left), right = yield* evaluate(node.right);
        return binary(node.operator, left, right, node.at);
      }
    }
  }

  const result = inline ? atom(1) : expression(0, 1);
  if (!inline) {
    space();
    if (cursor !== source.length) throw new ExpressionFailure('Unexpected expression token.', cursor);
  }
  return { value: yield* evaluate(result), end: cursor };
}

/** PlantUML Preprocessing, “Variable definition [=, ?=]” and expressions.
 * Preserve signed 32-bit integers separately from authored display strings.
 * https://plantuml.com/preprocessing */
export function* evaluateScalar(
  source: string, lookup: Lookup, step: () => void, runtime: PreprocessRuntime,
  context: SourceResourceContext,
  defined = (name: string) => lookup(name) !== undefined,
): SourceWork<SourceValue> {
  return (yield* evaluateSourceExpression(source, lookup, step, runtime, context, defined, false)).value;
}

export function evaluateSourceReference(
  source: string, lookup: Lookup, step: () => void, runtime: PreprocessRuntime, context: SourceResourceContext,
) {
  return evaluateSourceExpression(source, lookup, step, runtime, context, name => lookup(name) !== undefined, true);
}
