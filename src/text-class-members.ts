import type { Member, Visibility } from './model.js';

const visibility: Record<string, Visibility> = {
  '+': 'public', '-': 'private', '#': 'protected', '~': 'package',
};

function parameters(value: string): string[] {
  const fields: string[] = [];
  let start = 0;
  let depth = 0;
  for (let index = 0; index < value.length; index++) {
    const character = value[index]!;
    if ('(<[{'.includes(character)) depth++;
    else if (')>]}'.includes(character)) depth--;
    else if (character === ',' && depth === 0) {
      fields.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  const last = value.slice(start).trim();
  if (last) fields.push(last);
  return fields;
}

export function lowerClassMember(row: string): { field: 'attributes' | 'operations'; member: Member } {
  const modifiers = new Set<string>();
  // Public PlantUML Class guide, “Static and abstract”. These modifiers affect
  // the authored member row; the renderer receives parsed presentation flags.
  const source = row.replace(/\{(static|classifier|abstract)\}/gi, (_, modifier: string) => {
    modifiers.add(modifier.toLowerCase());
    return '';
  }).trim();
  const match = /^([+#~\-])?\s*([A-Za-z_][\w-]*)(?:\((.*)\))?(?:\s*:\s*([^=]+?))?(?:\s*=\s*(.+))?$/.exec(source);
  if (!match) return { field: 'attributes', member: row };
  const [, prefix, name, argumentsText, typeText, value] = match;
  const signature = typeText?.trim().match(/^(.*?)(?:\s*\[([^\]]+)\])?$/);
  const type = signature?.[1]?.trim();
  const multiplicity = signature?.[2]?.trim();
  const operation = argumentsText !== undefined;
  return {
    field: operation ? 'operations' : 'attributes',
    member: {
      name: name!,
      ...(prefix && { visibility: visibility[prefix]! }),
      ...(type && { type }),
      ...(value !== undefined && { value: value.trim() }),
      ...(operation && { parameters: parameters(argumentsText) }),
      ...(multiplicity && { multiplicity }),
      ...((modifiers.has('static') || modifiers.has('classifier')) && { static: true }),
      ...(modifiers.has('abstract') && { abstract: true }),
    },
  };
}
