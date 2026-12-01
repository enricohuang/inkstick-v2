import type { DiagramNode } from './model.js';

type Shape = NonNullable<DiagramNode['containerShape']>;
type Segment = { value: string; offset: number };

export const workflowContainerHead = /^(group|partition|package|rectangle|card)(?=\s|\{|$)/i;
export const workflowContainerClose = /^(?:\}|end\s*group)$/i;

/** PlantUML Activity, “Grouping” and “Partition”. A closing brace
 * on its own line exits the display scope. A brace in the written
 * title remains text unless it is the final opening brace.
 * https://plantuml.com/activity-diagram-beta#772273da3919bcd1 */
export function readWorkflowContainer(value: string): {
  shape: Shape;
  title: Segment;
  colors: Segment[];
  literalQuote?: number;
  noticeTitle?: string;
} | undefined {
  const head = workflowContainerHead.exec(value);
  if (!head) return;
  const shape = head[1]!.toLowerCase() as Shape;
  const braced = value.endsWith('{');
  const header = braced ? value.slice(0, -1).trimEnd() : value;
  const colors: Segment[] = [];
  const rest = header.slice(head[0].length).trimStart();
  let start = header.length - rest.length;
  const leading = /^#\S+/.exec(rest);
  if (leading) {
    colors.push({ value: leading[0], offset: start });
    start += leading[0].length;
    start += header.slice(start).length - header.slice(start).trimStart().length;
  }
  const label = header.slice(start);
  const quoted = /^"((?:[^"\\]|\\.)*)"/d.exec(label);
  if (quoted && /^(?:\s*#\S+)?\s*$/.test(label.slice(quoted[0].length))) {
    const color = /#\S+/.exec(label.slice(quoted[0].length));
    if (color) colors.push({ value: color[0], offset: start + quoted[0].length + color.index });
    const title = { value: quoted[1]!, offset: start + 1 };
    // The plain migration text keeps written inline markup and \n escapes.
    // Quotes and escaped backslashes are the only quote delimiters removed.
    const noticeTitle = braced ? undefined : title.value.replace(/\\(["\\])/g, '$1');
    return { shape, title, colors, noticeTitle };
  }
  const trailing = /(?:^|\s)(#\S+)$/d.exec(label);
  if (trailing) colors.push({ value: trailing[1]!, offset: start + trailing.indices![1]![0] });
  const title = { value: (trailing ? label.slice(0, trailing.index) : label).trimEnd(), offset: start };
  return {
    shape, title, colors, noticeTitle: braced ? undefined : title.value,
    ...(label[0] === '"' && { literalQuote: start }),
  };
}
