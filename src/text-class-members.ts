import type { Hyperlink, Member, Visibility } from './model.js';
import { memberMandatory } from './members.js';
import { maskDisplayPunctuation, matchDisplaySyntax } from './text-display.js';

const visibility: Record<string, Visibility> = {
  '+': 'public', '-': 'private', '#': 'protected', '~': 'package',
};

function parameters(value: string, preserveMalformed = false): string[] {
  const fields: string[] = [];
  const syntax = maskDisplayPunctuation(value);
  let start = 0;
  let depth = 0;
  for (let index = 0; index < value.length; index++) {
    const character = syntax[index]!;
    if ('(<[{'.includes(character)) depth++;
    else if (')>]}'.includes(character)) depth--;
    else if (character === ',' && depth === 0) {
      const field = value.slice(start, index).trim();
      if (!field && preserveMalformed) return [value.trim()];
      fields.push(field);
      start = index + 1;
    }
  }
  const last = value.slice(start).trim();
  if (last) fields.push(last);
  else if (start && preserveMalformed) return [value.trim()];
  return fields;
}

type StructuredMember = Exclude<Member, string>;
type MemberField = 'attributes' | 'operations';
interface LoweredMember { field: MemberField; member: Member }
interface MarkedMember extends LoweredMember {
  member: StructuredMember;
  markerOffset?: number;
  caption: string;
  displayKind: 'method' | 'field';
}

function memberParts(row: string, displayKinds = false) {
  const modifiers = new Set<string>();
  const ignoredKinds: { name: string; offset: number }[] = [];
  // Public PlantUML Class guide, “Static and abstract”. These modifiers affect
  // the authored member row; the renderer receives parsed presentation flags.
  // The same guide's “Defining fields and methods” section defines the
  // optional {field} and {method} display overrides.
  // https://plantuml.com/class-diagram
  const tokens = displayKinds ? /\{(static|classifier|abstract|field|method)\}/gi : /\{(static|classifier|abstract)\}/gi;
  const parts: string[] = [];
  let from = 0;
  for (const match of maskDisplayPunctuation(row).matchAll(tokens)) {
    const authored = match[1]!;
    const lower = authored.toLowerCase();
    parts.push(row.slice(from, match.index));
    from = match.index + match[0].length;
    if (displayKinds) from += /^\s*/.exec(row.slice(from))![0].length;
    // Kind markers are exact lowercase spellings. Typography markers
    // still apply in any case, per the Class member syntax above.
    if ((lower === 'field' || lower === 'method') && authored !== lower)
      ignoredKinds.push({ name: authored, offset: match.index });
    else modifiers.add(lower);
  }
  const text = (parts.join('') + row.slice(from)).trim();
  return { text, modifiers, ignoredKinds };
}

function modifierPresentation(modifiers: ReadonlySet<string>) {
  return {
    ...((modifiers.has('static') || modifiers.has('classifier')) && { static: true }),
    ...(modifiers.has('abstract') && { abstract: true }),
  };
}

function structuredMember(source: string, modifiers: ReadonlySet<string>, linked = false): StructuredMember | undefined {
  const match = matchDisplaySyntax(/^([+#~\-])?\s*([A-Za-z_][\w-]*)(?:\((.*)\))?(?:\s*:\s*([^=]+?))?(?:\s*=\s*(.+))?$/d, source);
  if (!match) return;
  const [, prefix, name, argumentsText, typeText, value] = match;
  if (linked && (modifiers.has('field') && argumentsText !== undefined || typeText === undefined && value !== undefined)) return;
  const signature = typeText && matchDisplaySyntax(/^(.*?)(?:\s*\[([^\]]+)\])?$/d, typeText.trim());
  const type = signature?.[1]?.trim();
  const multiplicity = signature?.[2]?.trim();
  return {
    name: name!,
    ...(prefix && { visibility: visibility[prefix]! }),
    ...(type && { type }),
    ...(value !== undefined && { value: value.trim() }),
    ...(argumentsText !== undefined && { parameters: parameters(argumentsText, linked) }),
    ...(multiplicity && { multiplicity }),
    ...modifierPresentation(modifiers),
  };
}

export function lowerClassMember(row: string): LoweredMember {
  const { text, modifiers } = memberParts(row);
  const member = structuredMember(text, modifiers);
  return { field: member?.parameters === undefined ? 'attributes' : 'operations', member: member ?? row };
}

/** A recognized modifier can remove an entire row from the display.
 * Preserve inactive spellings and their offsets for source diagnostics. */
export function readMemberPresentation(row: string) {
  if (!row.includes('{') && !row.startsWith('\\') && !(row.length === 1 && visibility[row])) return;
  const parsed = memberParts(row, true);
  const kindMarker = parsed.modifiers.has('field') || parsed.modifiers.has('method') || parsed.ignoredKinds.length > 0;
  // PlantUML Class “Defining visibility”. An escape or a remaining
  // solitary sign makes this a literal caption, including when a
  // preceding role modifier selects its display compartment.
  // https://plantuml.com/class-diagram
  const escaped = parsed.text.startsWith('\\') && Boolean(visibility[parsed.text[1]!]);
  const literalPrefix = escaped || parsed.text.length === 1 && Boolean(visibility[parsed.text]);
  if (kindMarker || literalPrefix || !parsed.text && parsed.modifiers.size) return {
    ...parsed, text: escaped ? parsed.text.slice(1) : parsed.text, literalPrefix,
    ...(escaped && { escapeOffset: row.indexOf('\\') }),
  };
}

/** PlantUML Class “Defining fields and methods” gives the lowercase
 * method modifier priority. Object “Adding fields” keeps the caption
 * in a slot even when it uses a method glyph. UML 2.5.1 §9.9.20
 * distinguishes the slot from its defining feature.
 * https://plantuml.com/class-diagram
 * https://plantuml.com/object-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function lowerExplicitMember({ text, modifiers, ignoredKinds, literalPrefix }: NonNullable<ReturnType<typeof readMemberPresentation>>,
  objectSlot: boolean): MarkedMember | undefined {
  if (!text || memberMandatory(text)) return;
  const asField = modifiers.has('field'), asMethod = modifiers.has('method');
  const hasSignature = maskDisplayPunctuation(text).includes('(');
  const method = asMethod || !asField && hasSignature;
  const displayKind = method ? 'method' : 'field';
  const field = method && !objectSlot ? 'operations' : 'attributes';
  const typed = literalPrefix ? undefined : structuredMember(text, modifiers);
  const parsedVisibility = literalPrefix ? undefined : visibility[text[0]!];
  let member: StructuredMember;
  if (!typed || !method && typed.parameters !== undefined) {
    member = { name: text, display: text, ...(parsedVisibility && { visibility: parsedVisibility }),
      ...(literalPrefix && { literalPrefix: true }), ...modifierPresentation(modifiers) };
  } else {
    const { parameters, ...slot } = typed;
    member = field === 'operations' ? {
      ...slot, parameters: parameters ?? [], ...(parameters === undefined && { display: text }),
    } : slot;
  }
  if (objectSlot && (asField || asMethod || hasSignature || !typed && (modifiers.size > 0 || ignoredKinds.length > 0))) {
    member.display = text;
    member.displayKind = displayKind;
    if (method && (asField || !hasSignature)) member.filterAsField = true;
  }
  return { field, member, caption: text, displayKind };
}

/** PlantUML Information Engineering “Entities” places the marker before
 * the actual member spelling. Class modifier tokens can precede the
 * marker and a later visibility-looking prefix is part of the caption.
 * Keep the star column available before lowering the member signature.
 * https://plantuml.com/ie-diagram
 * https://plantuml.com/class-diagram */
export function lowerMarkedMember(row: string, objectSlot: boolean, link?: Hyperlink): MarkedMember | undefined {
  if (!row.includes('*')) return;
  const { text, modifiers } = memberParts(row, true);
  const mandatory = memberMandatory(text);
  const leadingVisibility = visibility[text[0]!];
  if (!mandatory && !(leadingVisibility && text.slice(1).trimStart().startsWith('*'))) return;
  const caption = mandatory ? text.slice(1).trimStart() : text;
  const literalPrefix = mandatory && Boolean(visibility[caption[0]!]);
  const method = modifiers.has('method') || !modifiers.has('field') && maskDisplayPunctuation(caption).includes('(');
  const displayKind = method ? 'method' : 'field';
  const field = method && !objectSlot ? 'operations' : 'attributes';
  const typed = mandatory && !literalPrefix ? structuredMember(caption, modifiers, Boolean(link)) : undefined;
  let member: StructuredMember;
  if (typed) {
    const { parameters, ...signature } = typed;
    member = objectSlot && method ? { ...signature, display: caption, displayKind }
      : { ...signature, ...(parameters !== undefined && { parameters }) };
  } else member = { name: caption, display: caption, ...modifierPresentation(modifiers),
    ...(!mandatory && { visibility: leadingVisibility }), ...(literalPrefix && { literalPrefix: true }),
    ...(objectSlot && method && { displayKind }) };
  return { field, caption, displayKind, ...(mandatory && { markerOffset: row.indexOf('*') }),
    member: { ...member, ...(mandatory && { mandatory: true }), ...(link && { link }) } };
}

/** Free-form rows still need a typed address for their own URL. Object
 * methods keep their authored caption and display kind in the slot column.
 * PlantUML Class guide, "Defining fields and methods", and Object guide,
 * "Adding fields". https://plantuml.com/class-diagram
 * https://plantuml.com/object-diagram */
export function lowerLinkedClassMember(row: string, link: Hyperlink, objectSlot: boolean): LoweredMember {
  const { text, modifiers } = memberParts(row, true);
  const display = text || row;
  const member = structuredMember(text, modifiers, true);
  const method = modifiers.has('method') || (!modifiers.has('field') && maskDisplayPunctuation(text).includes('('));
  const field = method && !objectSlot ? 'operations' : 'attributes';
  if (!member) {
    const prefix = visibility[display[0]!];
    const presentation = modifierPresentation(modifiers);
    const styledField = modifiers.has('field') || presentation.static || presentation.abstract;
    return { field, member: {
      name: display, display, ...(prefix && { visibility: prefix }), ...presentation,
      ...(objectSlot && (method || styledField) && { displayKind: method ? 'method' : 'field' }),
      link,
    } };
  }
  if (objectSlot && (method || modifiers.has('field'))) {
    const { parameters: _parameters, ...slot } = member;
    return { field, member: { ...slot, display, displayKind: method ? 'method' : 'field', link } };
  }
  return {
    field,
    member: {
      ...member,
      ...(method && member.parameters === undefined && { display, parameters: [] }),
      ...(method && member.type?.startsWith(':') && { display }),
      link,
    },
  };
}
