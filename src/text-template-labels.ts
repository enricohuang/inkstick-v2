const pairs = new Map([['<', '>'], ['(', ')'], ['[', ']'], ['{', '}']]);

export interface TextTemplateLabels {
  open: number;
  end: number;
  caption: string;
  parameters: { label: string; offset: number }[];
}

/** Interpret the angle list as written display labels. Nested groups may
 * contain their own commas. These labels decorate the classifier using
 * the signature box shown in UML 2.5.1 §7.3.4.
 * PlantUML Class, “Use generics”. https://plantuml.com/class-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function readTextTemplateLabels(text: string, start: number): TextTemplateLabels |
  { issue: { offset: number; message: string; hint: string; expected?: string[] } } | undefined {
  const open = start + text.slice(start).search(/\S|$/);
  if (text[open] !== '<' || text[open + 1] === '<') return;
  const closing: string[] = ['>'];
  let quote: string | undefined;
  let parameterStart = open + 1;
  const parameters: TextTemplateLabels['parameters'] = [];
  const store = (end: number) => {
    const written = text.slice(parameterStart, end);
    parameters.push({ label: written.trim(), offset: end - written.trimStart().length });
  };
  for (let cursor = parameterStart; cursor < text.length; cursor++) {
    const character = text[cursor]!;
    if (quote) {
      if (character === '\\') cursor++;
      else if (character === quote) quote = undefined;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      continue;
    }
    const close = pairs.get(character);
    if (close) closing.push(close);
    else if (character === closing.at(-1) && !(character === '>' && /[-=]/.test(text[cursor - 1]!))) {
      closing.pop();
      if (closing.length) continue;
      const caption = text.slice(open + 1, cursor);
      if (!caption.trim()) return { issue: {
        offset: open, message: 'A template parameter box cannot be empty.',
        hint: 'Write a label such as <T> or omit the angle brackets.',
      } };
      store(cursor);
      // A loose comma can be part of a caption. Keep that text together
      // since canonical parameter labels cannot be empty.
      const labels = parameters.some(parameter => !parameter.label)
        ? [{ label: caption.trim(), offset: open + 1 }] : parameters;
      return { open, end: cursor + 1, caption, parameters: labels };
    } else if (character === ',' && closing.length === 1) {
      store(cursor);
      parameterStart = cursor + 1;
    }
  }
  return { issue: {
    offset: open, message: 'Unclosed template parameter list.',
    hint: 'Balance nested groups and finish the list with > on this declaration.', expected: ['>'],
  } };
}
