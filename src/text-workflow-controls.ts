interface ControlCaption {
  value: string;
  offset: number;
  end: number;
}

interface ControlIssue {
  message: string;
  hint: string;
  offset: number;
  expected?: string[];
  code?: 'text-unsupported';
}

export const whileHead = /^while(?=\s|\(|$)/i;
export const whileClose = /^end\s*while(?=\s|\(|;|$)/i;

const afterSpace = (text: string, start: number) => start + (text.slice(start).match(/^\s*/)?.[0].length ?? 0);

/** Read nested parentheses inside display text, including quoted and escaped
 * characters. Control captions are label data and have no evaluated code. */
export function workflowControlCaption(text: string, start: number): ControlCaption | ControlIssue {
  const opening = afterSpace(text, start);
  if (text[opening] !== '(') return {
    message: 'Expected a parenthesized condition or branch label.',
    hint: 'Put the condition or branch label in parentheses: (text).',
    expected: ['('], offset: opening,
  };
  let depth = 1;
  let quoted = false;
  let index = opening + 1;
  for (; index < text.length && depth; index++) {
    const char = text[index]!;
    if (char === '\\') { index++; continue; }
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === '(') depth++;
    else if (!quoted && char === ')') depth--;
  }
  if (depth) return {
    message: 'Unclosed condition or branch label.', hint: 'Add a closing parenthesis.', expected: [')'], offset: opening,
  };
  const startOfCaption = afterSpace(text, opening + 1);
  return { value: text.slice(opening + 1, index - 1).trim(), offset: Math.min(startOfCaption, index - 1), end: index };
}

/** PlantUML Activity, “While loop”, uses a predicate and an optional is
 * caption. The closer owns the separate exit cue. Parentheses are
 * display text, so nested function-like captions stay together.
 * https://plantuml.com/activity-diagram-beta#while-loop */
export function readWhileCondition(text: string, prefix: number): { condition: ControlCaption; branch?: ControlCaption } | ControlIssue {
  const condition = workflowControlCaption(text, prefix);
  if ('message' in condition) return condition;
  let next = afterSpace(text, condition.end);
  let branch: ControlCaption | undefined;
  const is = /^is(?=\s|\(|$)/i.exec(text.slice(next));
  if (is) {
    const caption = workflowControlCaption(text, next + is[0].length);
    if ('message' in caption) return caption;
    branch = caption;
    next = afterSpace(text, caption.end);
  }
  if (next !== text.length) return {
    message: 'Unexpected text after the while-loop condition.',
    hint: 'Write while (condition) or while (condition) is (continue label).', offset: next,
  };
  return { condition, branch };
}

export function readWhileExit(text: string, prefix: number): { branch?: ControlCaption } | ControlIssue {
  let next = afterSpace(text, prefix);
  let branch: ControlCaption | undefined;
  if (text[next] === '(') {
    const caption = workflowControlCaption(text, next);
    if ('message' in caption) return caption;
    if (!caption.value) return {
      message: 'An endwhile branch label cannot be empty.',
      hint: 'Omit the label or give it nonempty text.', offset: next,
    };
    branch = caption;
    next = afterSpace(text, caption.end);
  }
  if (text[next] === ';' && (!branch || next === branch.end)) next = afterSpace(text, next + 1);
  if (next !== text.length) return {
    message: 'Unexpected text after the while-loop closer.',
    hint: 'Write endwhile or end while with an optional (exit label). Place a semicolon directly after the label.',
    offset: next,
  };
  return { branch };
}

export const repeatHead = /^repeat(?:\s*:|$)/i;
export const repeatClose = /^repeat\s+while(?=\s|\(|$)/i;

export interface RepeatClosure {
  condition: ControlCaption;
  passing?: ControlCaption;
  exit?: ControlCaption;
  caption?: { value: string; offset: number };
  paint?: { value: string; offset: number };
}

/** PlantUML Activity, “Repeat loop”, owns the inline caption on the
 * return. Its text continues to the end of the statement, including
 * literal semicolons. A standalone arrow uses a different grammar.
 * https://plantuml.com/activity-diagram-beta#repeat-loop */
export function readRepeatCondition(text: string, prefix: number): RepeatClosure | ControlIssue {
  const condition = workflowControlCaption(text, prefix);
  if ('message' in condition) return condition;
  const read: RepeatClosure = { condition };
  let next = afterSpace(text, condition.end);
  for (const [clause, field] of [[/^is(?=\s|\(|$)/i, 'passing'], [/^not(?=\s|\(|$)/i, 'exit']] as const) {
    const word = clause.exec(text.slice(next));
    if (!word) continue;
    const caption = workflowControlCaption(text, next + word[0].length);
    if ('message' in caption) return caption;
    read[field] = caption;
    next = afterSpace(text, caption.end);
  }
  // A repeat suffix owns its complete arrow. Standalone Activity arrows
  // also have a literal list interpretation and use a separate fallback.
  if (text.startsWith('-[', next)) {
    const end = text.indexOf(']', next + 2);
    if (end < 0 || !text.startsWith(']->', end)) return {
      message: 'Expected a complete repeat arrow head.',
      hint: 'Write -[OPTIONS]-> with no space at either bracket.', offset: next,
    };
    read.paint = { value: text.slice(next + 2, end), offset: next + 2 };
    next = afterSpace(text, end + 3);
    read.caption = { value: text.slice(next), offset: next };
    return read;
  }
  if (text.startsWith('->', next)) {
    const offset = afterSpace(text, next + 2);
    read.caption = { value: text.slice(offset), offset };
    return read;
  }
  if (next !== text.length) return {
    message: 'Unexpected text after the repeat-loop condition.',
    hint: 'Write repeat while (condition) with optional is (return), not (exit), and -> caption.',
    offset: next,
  };
  return read;
}

export const ifHead = /^if(?=\s|\(|$)/i;
export const elseHead = /^else(?=\s|\(|$)/i;
const elseIfHead = /^(?:elseif|else\s+if)(?=\s|\(|$)/i;
export const ifCloseHead = /^end\s*if(?=\s|;|$)/i;
export const ifCloser = /^end\s*if;?$/i;

/** A caption before elseif names the preceding predicate's false flow.
 * The head retains its physical span after nested caption parentheses.
 * PlantUML Activity, “Several tests (horizontal mode)”.
 * https://plantuml.com/activity-diagram-beta#several-tests-horizontal-mode */
export function workflowElseIf(value: string): { start: number; end: number; fallback?: ControlCaption } | undefined {
  const direct = elseIfHead.exec(value);
  if (direct) return { start: 0, end: direct[0].length };
  if (value[0] !== '(') return;
  const fallback = workflowControlCaption(value, 0);
  if ('message' in fallback) return;
  const start = afterSpace(value, fallback.end);
  const head = elseIfHead.exec(value.slice(start));
  if (head) return { start, end: start + head[0].length, fallback };
}

/** PlantUML Activity, “Conditional [if, then, else, endif]”.
 * The is, equals and then captions feed the same guarded outgoing edge.
 * https://plantuml.com/activity-diagram-beta */
export function readWorkflowConditional(text: string, start: number): { condition: ControlCaption; branch?: ControlCaption } | ControlIssue {
  const condition = workflowControlCaption(text, start);
  if ('message' in condition) return condition;
  let next = afterSpace(text, condition.end);
  let branch: ControlCaption | undefined;
  const matcher = /^(?:is|equals)(?=\s|\(|$)/i.exec(text.slice(next));
  if (matcher) {
    const matched = workflowControlCaption(text, next + matcher[0].length);
    if ('message' in matched) return matched;
    branch = matched;
    next = afterSpace(text, matched.end);
  }
  const then = /^then(?=\s|\(|$)/i.exec(text.slice(next));
  if (!then) return {
    message: 'Expected then after the condition.',
    hint: 'Write then after the parenthesized condition or match label.', expected: ['then'], offset: next,
  };
  next = afterSpace(text, next + then[0].length);
  if (text[next] === '(') {
    const caption = workflowControlCaption(text, next);
    if ('message' in caption) return caption;
    if (!branch?.value) branch = caption;
    next = afterSpace(text, caption.end);
  }
  if (next !== text.length) {
    const inlineElse = /^else(?=\s|\(|$)/i.test(text.slice(next));
    return {
      message: inlineElse ? 'Inline else clauses are outside this compact workflow statement.' : 'Unexpected text after then.',
      hint: 'Put each action and the final else on its own line.',
      offset: next, ...(inlineElse && { code: 'text-unsupported' }),
    };
  }
  return { condition, branch };
}

export function readWorkflowElse(text: string, start: number): { branch?: ControlCaption } | ControlIssue {
  const opening = afterSpace(text, start);
  if (opening === text.length) return {};
  const branch = workflowControlCaption(text, opening);
  if ('message' in branch) return branch;
  const next = afterSpace(text, branch.end);
  if (next !== text.length) return {
    message: 'Unexpected text after else.', hint: 'Put the branch body on the following lines.', offset: next,
  };
  return { branch };
}

export const switchHead = /^switch(?=\s|\(|$)/i;
export const switchCase = /^case(?=\s|\(|$)/i;
export const switchCloseHead = /^end\s*switch(?=\s|;|$)/i;

export function readSwitchCaption(text: string, start: number): ControlCaption | ControlIssue {
  const caption = workflowControlCaption(text, start);
  if ('message' in caption) return caption;
  const next = afterSpace(text, caption.end);
  if (next !== text.length) return {
    message: 'Unexpected text after the switch caption.',
    hint: 'Put the case body on the following lines.', offset: next,
  };
  return caption;
}
