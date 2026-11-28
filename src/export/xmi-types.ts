import type { Diagnostic } from '../diagnostics.js';
import type { Diagram, GraphDiagram, SequenceDiagram } from '../model.js';

export const xmiDialects = ['standard', 'star', 'argo', 'script'] as const;
export type XmiDialect = (typeof xmiDialects)[number];

export const legacyXmiUmlNamespace = 'href://org.omg/UML/1.3';
export const inkstickXmiNamespace = 'urn:inkstick:xmi:1';
export const modernXmiUmlNamespace = 'http://www.omg.org/spec/UML/20110701';
export const modernXmiNamespace = 'http://schema.omg.org/spec/XMI/2.1';
export const sequenceXmiUmlNamespace = modernXmiUmlNamespace;
export const sequenceXmiNamespace = modernXmiNamespace;
export const maxXmiBytes = 16_000_000;
export const maxXmiDepth = 256;

export interface XmiOptions {
  dialect?: XmiDialect;
  metadata?: boolean;
}

interface XmiBase<Model extends Diagram> {
  xml: string;
  format: 'xmi';
  mimeType: 'application/vnd.xmi+xml';
  dialect: XmiDialect;
  model: Model;
  diagnostics: Diagnostic[];
}

interface ClassCarrierResult extends XmiBase<GraphDiagram> {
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

export interface StateXmiResult extends XmiBase<GraphDiagram> {
  family: 'state';
  serialization: { xmiVersion: '1.1'; umlVersion: '1.4' } | { xmiVersion: '2.1'; umlVersion: '2.4.1' };
  vertexCount: number;
  stateCount: number;
  pseudostateCount: number;
  regionCount: number;
  transitionCount: number;
  commentCount: number;
}

export const structuralXmiFamilies = ['component', 'package', 'deployment', 'use-case'] as const;
export type StructuralXmiFamily = (typeof structuralXmiFamilies)[number];

export interface StructuralXmiResult extends XmiBase<GraphDiagram> {
  family: StructuralXmiFamily;
  serialization: { xmiVersion: '1.1'; umlVersion: '1.4' } | { xmiVersion: '2.1'; umlVersion: '2.4.1' };
  entityCount: number;
  classifierCount: number;
  packageCount: number;
  relationshipCount: number;
  commentCount: number;
}

export type GraphXmiResult = ClassXmiResult | ObjectXmiResult | StateXmiResult | StructuralXmiResult;
export interface SequenceXmiResult extends XmiBase<SequenceDiagram> {
  family: 'sequence';
  serialization: { xmiVersion: '1.2'; umlVersion: '1.4' } | { xmiVersion: '2.1'; umlVersion: '2.4.1' };
  participantCount: number;
  messageCount: number;
  occurrenceCount: number;
  fragmentCount: number;
  executionCount: number;
}

export type XmiResult = GraphXmiResult | SequenceXmiResult;

type IdentitySpace = 'node' | 'edge' | 'member' | 'participant' | 'event' | 'occurrence' | 'operand' |
  'guard' | 'expression' | 'execution' | 'base' | 'action' | 'region' | 'behavior';

/** XMI identity definitions and references share an XML NCName space.
 * Prefix the canonical identity domain and hex-encode the UTF-8 value so IDs
 * remain independent of labels, layout and XML punctuation. */
export function xmiIdentity(kind: IdentitySpace, identity: string): string {
  return `${kind}_${Buffer.from(identity, 'utf8').toString('hex')}`;
}
