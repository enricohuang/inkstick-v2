import type { DocumentText, SequenceDiagram, SequenceEvent, SequencePageBreak } from './model.js';

/** A page boundary follows event traversal order, including operand scopes. */
export function sequencePageBreaks(events: readonly SequenceEvent[]): SequencePageBreak[] {
  const result: SequencePageBreak[] = [];
  const walk = (events: readonly SequenceEvent[], depth: number) => {
    if (depth > 20) return;
    for (const event of events) {
      if (event.type === 'page-break') result.push(event);
      else if (event.type === 'group') walk(event.events, depth + 1);
      else if (event.type === 'fragment') {
        for (const operand of event.operands) walk(operand.events, depth + 1);
      }
    }
  };
  walk(events, 0);
  return result;
}

/** Page variables are evaluated only in selected presentation views. */
export function sequenceHasPageTemplates(diagram: SequenceDiagram): boolean {
  return [diagram.title, diagram.header?.text, diagram.footer?.text, diagram.caption?.text, diagram.legend?.text,
    ...(diagram.notices ?? []).map(notice => notice.text)].some(text =>
    text !== undefined && /%(?:page|lastpage)%/.test(text));
}

export function sequencePageDiagram(
  diagram: SequenceDiagram, number: number, count: number, title?: string,
): SequenceDiagram {
  const interpolate = (text: string) => text.replaceAll('%page%', String(number)).replaceAll('%lastpage%', String(count));
  const block = <T extends DocumentText>(value: T): T => ({ ...value, text: interpolate(value.text) });
  return {
    ...diagram, title: interpolate(number === 1 ? diagram.title : title ?? ''),
    ...(diagram.header && { header: block(diagram.header) }),
    ...(diagram.footer && { footer: block(diagram.footer) }),
    ...(diagram.caption && { caption: block(diagram.caption) }),
    ...(diagram.legend && { legend: block(diagram.legend) }),
    ...(diagram.notices && { notices: diagram.notices.map(block) }),
  };
}
