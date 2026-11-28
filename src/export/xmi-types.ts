import type { Diagnostic } from '../diagnostics.js';
import type { GraphDiagram } from '../model.js';

export const xmiDialects = ['standard', 'star', 'argo', 'script'] as const;
export type XmiDialect = (typeof xmiDialects)[number];

export const legacyXmiUmlNamespace = 'href://org.omg/UML/1.3';
export const inkstickXmiNamespace = 'urn:inkstick:xmi:1';
export const maxXmiBytes = 16_000_000;
export const maxXmiDepth = 256;

export interface XmiOptions {
  dialect?: XmiDialect;
  metadata?: boolean;
}

interface ClassCarrierResult {
  xml: string;
  format: 'xmi';
  mimeType: 'application/vnd.xmi+xml';
  dialect: XmiDialect;
  model: GraphDiagram;
  diagnostics: Diagnostic[];
  serialization: { xmiVersion: '1.1'; umlVersion: '1.4' };
  classifierCount: number;
  relationshipCount: number;
}

export interface ClassXmiResult extends ClassCarrierResult {
  family: 'class';
}

export interface ObjectXmiResult extends ClassCarrierResult {
  family: 'object';
  objectCount: number;
}

export type GraphXmiResult = ClassXmiResult | ObjectXmiResult;
export type XmiResult = GraphXmiResult;

type IdentitySpace = 'node' | 'edge' | 'member' | 'participant' | 'event' | 'occurrence' | 'operand' |
  'guard' | 'expression' | 'execution' | 'base' | 'action' | 'region' | 'behavior';

/** XMI identity definitions and references share an XML NCName space.
 * Prefix the canonical identity domain and hex-encode the UTF-8 value so IDs
 * remain independent of labels, layout and XML punctuation. */
export function xmiIdentity(kind: IdentitySpace, identity: string): string {
  return `${kind}_${Buffer.from(identity, 'utf8').toString('hex')}`;
}
