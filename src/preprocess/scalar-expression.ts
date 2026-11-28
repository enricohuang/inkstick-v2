import type { PreprocessValue } from './types.js';

export class ExpressionFailure extends Error {
  constructor(message: string, readonly offset: number, readonly limit = false) {
    super(message);
  }
}

type Operator = '||' | '&&' | '==' | '!=' | '<' | '<=' | '>' | '>=' | '+' | '-' | '*' | '/' | '%';

type ScalarNode =
  | { kind: 'literal'; at: number; value: string | number }
  | { kind: 'name'; at: number; value: string }
  | { kind: 'call'; at: number; name: string; args: ScalarNode[] }
  | { kind: 'unary'; at: number; operator: '+' | '-' | '!'; value: ScalarNode }
  | { kind: 'binary'; at: number; operator: Operator; left: ScalarNode; right: ScalarNode };

const precedence: Record<Operator, number> = {
  '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '<=': 4, '>': 4, '>=': 4,
  '+': 5, '-': 5, '*': 6, '/': 6, '%': 6,
};

export function displayValue(value: PreprocessValue): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

export function truth(value: PreprocessValue): boolean {
  return typeof value === 'number' ? value !== 0
    : typeof value === 'string' ? value.length !== 0 : value !== null && value !== false;
}

const predicates: Readonly<Record<string, number>> = {
  '%true': 0, '%false': 0, '%not': 1, '%variable_exists': 1,
};

function integer(value: number, offset: number): number {
  if (!Number.isInteger(value) || value < -2_147_483_648 || value > 2_147_483_647)
    throw new ExpressionFailure('Integer is outside the signed 32-bit preprocessing range.', offset);
  return value || 0;
}

function binary(op: Operator, left: PreprocessValue, right: PreprocessValue, offset: number): PreprocessValue {
  if (op === '&&' || op === '||') return Number(op === '&&' ? truth(left) && truth(right) : truth(left) || truth(right));
  if (op === '+' && (typeof left !== 'number' || typeof right !== 'number')) {
    const prefix = displayValue(left), suffix = displayValue(right);
    if (prefix.length + suffix.length > 200_000)
      throw new ExpressionFailure('Expression string exceeds 200000 characters.', offset, true);
    return prefix + suffix;
  }
  if (precedence[op] <= 4) {
    const numeric = typeof left === 'number' || typeof right === 'number';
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
  if (typeof left !== 'number' || typeof right !== 'number')
    throw new ExpressionFailure('Arithmetic requires integer operands.', offset);
  if ((op === '/' || op === '%') && right === 0) throw new ExpressionFailure('Division by zero.', offset);
  return integer(op === '+' ? left + right : op === '-' ? left - right : op === '*' ? left * right
    : op === '/' ? Math.trunc(left / right) : left % right, offset);
}

/** PlantUML Preprocessing, “Variable definition [=, ?=]” and expressions.
 * Preserve signed 32-bit integers separately from authored display strings.
 * https://plantuml.com/preprocessing */
export function evaluateScalar(
  source: string, lookup: (name: string) => PreprocessValue | undefined, step: () => void,
  defined: (name: string) => boolean = name => lookup(name) !== undefined,
): PreprocessValue {
  let cursor = 0, operators = 0;
  const space = () => { while (cursor < source.length && /\s/.test(source[cursor]!)) cursor++; };
  const atom = (depth: number): ScalarNode => {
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
    cursor++;
    space();
    const args: ScalarNode[] = [];
    if (source[cursor] !== ')') {
      for (;;) {
        if (args.length >= 64) throw new ExpressionFailure('Call exceeds 64 arguments.', cursor, true);
        args.push(expression(0, depth + 1));
        space();
        if (source[cursor] !== ',') break;
        cursor++;
      }
    }
    if (source[cursor++] !== ')') throw new ExpressionFailure('Expected ).', cursor - 1);
    return { kind: 'call', at: start, name, args };
  };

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

  function evaluate(node: ScalarNode): PreprocessValue {
    step();
    switch (node.kind) {
      case 'name': {
        const value = lookup(node.value);
        return value === undefined ? node.value : value;
      }
      case 'call': {
        const { name, args, at } = node;
        if (!Object.hasOwn(predicates, name))
          throw new ExpressionFailure(`Unknown preprocessing function ${name}.`, at);
        if (args.length !== predicates[name])
          throw new ExpressionFailure(`${name} expects ${predicates[name]} arguments.`, at);
        const value = args[0] && evaluate(args[0]);
        if (name === '%variable_exists') return Number(defined(displayValue(value!)));
        if (name === '%not') return Number(!truth(value!));
        return Number(name === '%true');
      }
      case 'literal':
        return typeof node.value === 'number' ? integer(node.value, node.at) : node.value;
      case 'unary': {
        const { operator, value, at } = node;
        if (operator === '-' && value.kind === 'literal' && typeof value.value === 'number')
          return integer(-value.value, at);
        const evaluated = evaluate(value);
        if (operator === '!') return Number(!truth(evaluated));
        if (typeof evaluated !== 'number') throw new ExpressionFailure('Arithmetic requires integer operands.', at);
        return integer(operator === '-' ? -evaluated : evaluated, at);
      }
      case 'binary':
        return binary(node.operator, evaluate(node.left), evaluate(node.right), node.at);
    }
  }

  const result = expression(0, 1);
  space();
  if (cursor !== source.length) throw new ExpressionFailure('Unexpected expression token.', cursor);
  return evaluate(result);
}
