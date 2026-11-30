interface LaneText {
  text: string;
  offset: number;
}

interface WorkflowLane {
  name: LaneText;
  caption: LaneText;
  paint?: LaneText;
}

/** PlantUML Activity “Swimlanes” permits a display caption after an
 * alias and an optional color before it. Consume both components of
 * a horizontal gradient before resolving the lane's stable identity.
 * https://plantuml.com/activity-diagram-beta#dadd115c61036c7a */
export function readWorkflowLane(value: string): WorkflowLane | undefined {
  const parts = value.split('|');
  const colored = parts[1]?.startsWith('#');
  const horizontal = colored && parts.length === 5;
  const index = colored ? (horizontal ? 3 : 2) : 1;
  if (parts[0] !== '' || parts.length !== index + 2 || !parts[index]?.trim()) return;
  const read = (index: number): LaneText => {
    const raw = parts[index]!;
    return { text: raw.trim(), offset: parts.slice(0, index).reduce((sum, part) => sum + part.length + 1, 0) +
      raw.length - raw.trimStart().length };
  };
  return { name: read(index), caption: read(index + 1),
    ...(colored && { paint: { text: horizontal ? `${parts[1]}|${parts[2]}` : parts[1]!, offset: 1 } }) };
}
