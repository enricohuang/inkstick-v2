import type { NodeKind } from './model.js';

export const useCaseEndpoint = String.raw`(?:\([^()]+\)|:[^:]+:)`;
const name = String.raw`(?:[A-Za-z_][A-Za-z0-9_-]*|"(?:[^"\\]|\\.)*"|${useCaseEndpoint})`;
const declaration = new RegExp(String.raw`^(?:(actor|usecase|rectangle)\s+)?(${name})(?:\s+as\s+([A-Za-z_][A-Za-z0-9_-]*))?(?:\s*\{\s*(.*))?$`, 'id');

/** PlantUML Use Case guide, “Usecases” and “Actors”. */
export function useCaseEndpointKind(value: string): 'usecase' | 'actor' | undefined {
  if (value.startsWith('(')) return 'usecase';
  if (value.startsWith(':')) return 'actor';
}

export function readUseCaseDeclaration(value: string): {
  kind: Extract<NodeKind, 'actor' | 'usecase' | 'system'>;
  name: string;
  label?: string;
  alias?: string;
  tail?: string;
  offset: number;
} | undefined {
  const match = declaration.exec(value);
  if (!match) return undefined;
  const [, keyword, token, alias, tail] = match;
  const caption = token!.startsWith('"') || useCaseEndpointKind(token!) !== undefined;
  const label = caption ? token!.slice(1, -1).replace(/\\(["\\])/g, '$1') : undefined;
  const head = keyword?.toLowerCase();
  const kind = head === 'rectangle' ? 'system' : head === 'actor' || head === 'usecase' ? head : useCaseEndpointKind(token!);
  if (!kind || kind === 'system' && tail === undefined) return undefined;
  return { kind, name: label ?? token!, label, alias, tail, offset: match.indices![2]![0] };
}

/** PlantUML Use Case guide, “Complete example”, supplies dotted captions. */
export function useCaseRelation(caption: string | undefined): 'include' | 'extend' | undefined {
  if (caption === 'include' || caption === '<<include>>' || caption === '«include»') return 'include';
  if (caption === 'extend' || caption === 'extends' || caption === '<<extend>>' || caption === '«extend»') return 'extend';
}
