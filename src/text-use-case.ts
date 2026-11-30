import type { DescriptionShape } from './description-shapes.js';
import type { NodeKind } from './model.js';

export const useCaseEndpoint = String.raw`(?:\([^()]+\)|:[^:]+:)\/?`;
const identifier = '[A-Za-z_][A-Za-z0-9_-]*';
const identifierPattern = new RegExp(`^${identifier}$`);
const quoted = String.raw`"(?:[^"\\]|\\.)*"`;
const name = String.raw`(?:${identifier}|${quoted}|${useCaseEndpoint})`;
const declaration = new RegExp(String.raw`^(?:(actor\/?|usecase\/?|rectangle)\s+)?(${name})(?:\s+as\s+(${name}))?(?:\s*<<([^<>]+)>>)?(?:\s*\{\s*(.*))?$`, 'id');

/** PlantUML Use Case guide, “Usecases” and “Actors”. */
export function useCaseEndpointKind(value: string): 'usecase' | 'actor' | undefined {
  if (value.startsWith('(')) return 'usecase';
  if (value.startsWith(':')) return 'actor';
}

/** PlantUML Use Case guide, “Business Use Case”. The slash after the
 * closing delimiter changes the contour. A slash inside is caption text.
 * https://plantuml.com/use-case-diagram */
export function isBusinessUseCaseEndpoint(value: string): boolean {
  return useCaseEndpointKind(value) !== undefined && value.endsWith('/');
}

export function useCaseCaption(token: string): string {
  return token.slice(1, isBusinessUseCaseEndpoint(token) ? -2 : -1).replace(/\\(["\\])/g, '$1');
}

export function useCaseDescriptionShape(
  kind: 'actor' | 'usecase', business: boolean,
): Extract<DescriptionShape, 'actor' | 'usecase' | 'actor-business' | 'usecase-business'> {
  return business ? kind === 'actor' ? 'actor-business' : 'usecase-business' : kind;
}

export function readUseCaseDeclaration(value: string): {
  kind: Extract<NodeKind, 'actor' | 'usecase' | 'system'>;
  name: string;
  label?: string;
  alias?: string;
  tail?: string;
  offset: number;
  nameOffset: number;
  businessOffset?: number;
  stereotype?: { label: string; offset: number };
  keyword: boolean;
} | undefined {
  const match = declaration.exec(value);
  if (!match) return undefined;
  const [, keyword, token, other, rawStereotype, tail] = match;
  const first = token!;
  const firstCaption = first.startsWith('"') || useCaseEndpointKind(first) !== undefined;
  const businessKeyword = keyword?.endsWith('/') === true;
  const businessToken = isBusinessUseCaseEndpoint(first);
  const businessAlias = other !== undefined && isBusinessUseCaseEndpoint(other);
  const business = businessKeyword || businessToken || businessAlias;
  const reverse = (business || keyword !== undefined) && !firstCaption && other?.startsWith('"') === true;
  const alias = reverse ? first : other && useCaseEndpointKind(other) ? useCaseCaption(other) : other;
  if (other && !reverse && (!identifierPattern.test(alias!) || !business && other !== alias)) return undefined;
  const caption = reverse ? other : firstCaption ? first : undefined;
  const label = caption === undefined ? undefined : useCaseCaption(caption);
  const head = keyword?.toLowerCase();
  const kind = head === 'rectangle' ? 'system' : head?.startsWith('actor') ? 'actor'
    : head?.startsWith('usecase') ? 'usecase' : useCaseEndpointKind(first);
  if (!kind || kind === 'system' && tail === undefined) return undefined;
  const slots = match.indices!;
  const businessOffset = businessKeyword ? slots[1]![0] : businessToken ? slots[2]![1] - 1
    : businessAlias ? slots[3]![1] - 1 : undefined;
  // PlantUML Deployment “Appendix: Test of stereotype with style on all
  // element” shows the angle qualifier after the element name. Keep its
  // content origin distinct from the keyword and the display caption.
  // https://plantuml.com/deployment-diagram
  if (rawStereotype !== undefined && (kind === 'system' || !rawStereotype.trim())) return undefined;
  const stereotype = rawStereotype === undefined ? undefined : {
    label: rawStereotype.trim(),
    offset: slots[4]![0] + rawStereotype.length - rawStereotype.trimStart().length,
  };
  return {
    kind, name: label ?? first, label, alias, tail, offset: slots[reverse ? 3 : 2]![0],
    nameOffset: slots[other && !reverse ? 3 : 2]![0], businessOffset, stereotype, keyword: keyword !== undefined,
  };
}

/** PlantUML Use Case guide, “Complete example”, supplies dotted captions. */
export function useCaseRelation(caption: string | undefined): 'include' | 'extend' | undefined {
  if (caption === 'include' || caption === '<<include>>' || caption === '«include»') return 'include';
  if (caption === 'extend' || caption === 'extends' || caption === '<<extend>>' || caption === '«extend»') return 'extend';
}
