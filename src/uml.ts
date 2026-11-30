import { mixedStateKinds, mixedViewNotation } from './mixed-views.js';
import { diagramTypes } from './diagram-families.js';
import { notation, type Notation } from './registry.js';
import { legacyStateMachinePolicy, modernStateMachinePolicy, type StateMachinePolicy } from './state-machine-policy.js';
import { legacyActivityPolicy, modernActivityPolicy, type ActivityPolicy } from './activity-policy.js';
import { legacyImplementationPolicy, modernImplementationPolicy, type ImplementationPolicy } from './implementation-policy.js';
import type { DiagramType, GraphType, NodeKind, RelationKind } from './model.js';

export const supportedUmlVersions = ['1.4', '1.5', '2.4.1', '2.5', '2.5.1'] as const;
export type SupportedUmlVersion = (typeof supportedUmlVersions)[number];
export const defaultUmlVersion: SupportedUmlVersion = '2.5.1';

export interface UmlProfile<V extends string = SupportedUmlVersion> {
  readonly version: V;
  readonly specification: string;
  readonly scope: 'notation-subset';
  readonly notation: 'uml-1' | 'uml-2';
  readonly modelInterchange: boolean;
  readonly diagramInterchange: boolean;
  readonly execution: boolean;
  readonly diagramTypes: readonly DiagramType[];
  readonly capabilities: {
    readonly rangeSetMultiplicity: boolean;
    readonly combinedFragments: boolean;
    readonly ports: boolean;
    readonly associationClasses: boolean;
    readonly qualifiers: boolean;
    readonly incompleteMessages: boolean;
  };
}

export interface UmlSemanticRules {
  readonly stateMachine: StateMachinePolicy;
  readonly activity: ActivityPolicy;
  readonly implementation: ImplementationPolicy;
  readonly associationMultiplicity: RegExp;
  readonly multiplicityMode: 'range-set' | 'interval';
  readonly zeroMultiplicity: boolean;
  readonly compositeUpper: 'at-most-one' | 'exactly-one';
  readonly singleOperandFragments: readonly string[];
  readonly forbidsSynchronizationConditions: (source: NodeKind | undefined, target: NodeKind | undefined) => boolean;
}

export interface UmlBackend<V extends string = SupportedUmlVersion> {
  readonly profile: UmlProfile<V>;
  readonly notation: Readonly<Record<GraphType, Notation>>;
  readonly rules: UmlSemanticRules;
  allowsNode(type: GraphType, kind: NodeKind, mixedView?: boolean): boolean;
  allowsEdge(type: GraphType, kind: RelationKind, mixedView?: boolean): boolean;
}

const legacyCapabilities = {
  rangeSetMultiplicity: true, combinedFragments: false, ports: false,
  associationClasses: true, qualifiers: true, incompleteMessages: false,
} as const;
const modernCapabilities = {
  ...legacyCapabilities, rangeSetMultiplicity: false, combinedFragments: true, ports: true, incompleteMessages: true,
} as const;
const legacyDiagrams = ['class', 'object', 'component', 'package', 'deployment', 'use-case', 'activity', 'state', 'sequence', 'flowchart'] as const;

function profile<V extends SupportedUmlVersion>(version: V, legacy = false): UmlProfile<V> {
  return {
    version, specification: 'https://www.omg.org/spec/UML/' + version, scope: 'notation-subset',
    notation: legacy ? 'uml-1' : 'uml-2', modelInterchange: false, diagramInterchange: false, execution: false,
    diagramTypes: legacy ? legacyDiagrams : diagramTypes, capabilities: legacy ? legacyCapabilities : modernCapabilities,
  };
}

export const umlProfiles = {
  '1.4': profile('1.4', true), '1.5': profile('1.5', true),
  '2.4.1': profile('2.4.1'), '2.5': profile('2.5'), '2.5.1': profile('2.5.1'),
} satisfies { readonly [V in SupportedUmlVersion]: UmlProfile<V> };

const uml2Rules: UmlSemanticRules = {
  stateMachine: modernStateMachinePolicy,
  activity: modernActivityPolicy,
  implementation: modernImplementationPolicy,
  forbidsSynchronizationConditions: (source, target) => source === 'fork' || target === 'join',
  associationMultiplicity: /^(\*|\d+|\d+\.\.(\d+|\*))$/,
  multiplicityMode: 'interval', zeroMultiplicity: true, compositeUpper: 'at-most-one',
  singleOperandFragments: ['opt', 'loop', 'break', 'neg', 'assert'],
};
const legacyRules: UmlSemanticRules = {
  ...uml2Rules,
  stateMachine: legacyStateMachinePolicy,
  activity: legacyActivityPolicy,
  implementation: legacyImplementationPolicy,
  associationMultiplicity: /^\s*(?:\*|\d+(?:\s*\.\.\s*(?:\d+|\*))?)(?:\s*,\s*(?:\*|\d+(?:\s*\.\.\s*(?:\d+|\*))?))*\s*$/,
  multiplicityMode: 'range-set', zeroMultiplicity: false, singleOperandFragments: [],
};
const legacyNotation: Record<GraphType, Notation> = {
  ...notation,
  component: {
    ...notation.component,
    nodes: ['component', 'artifact', 'package', 'interface', 'provided-interface', 'class', 'datatype',
      'enumeration', 'object', 'association', 'association-class', 'group'],
    edges: notation.component.edges.filter(kind => !['assembly', 'connector', 'delegation'].includes(kind)),
  },
  deployment: {
    ...notation.deployment,
    nodes: [...notation.deployment.nodes.filter(kind => kind !== 'execution-environment'),
      'class', 'interface', 'datatype', 'enumeration', 'object', 'association', 'association-class', 'group'],
    edges: [...notation.deployment.edges, 'composition'],
  },
  package: { ...notation.package, edges: ['dependency', 'realization', 'view-connection'] },
  state: {
    ...notation.state,
    nodes: notation.state.nodes.filter(kind => !['entry-point', 'exit-point', 'terminate'].includes(kind)),
  },
  activity: {
    ...notation.activity,
    nodes: notation.activity.nodes.filter(kind => kind !== 'flow-final' && kind !== 'object'),
  },
};

function backend<V extends SupportedUmlVersion>(
  selected: UmlProfile<V>, rules: UmlSemanticRules, registry = notation,
): UmlBackend<V> {
  const available = selected.diagramTypes.filter((family): family is GraphType => Object.hasOwn(registry, family));
  const mixed = (family: GraphType, enabled: boolean | undefined) => enabled && (family === 'class' || family === 'object');
  return {
    profile: selected, rules, notation: registry,
    // Comment is shared by graph families. UML 2.5.1 §§7.2.3.2 and 7.8.2
    // describe it at Element level, independent of classifier or behavior kinds.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    allowsNode(type, kind, mixedView) {
      // A graphical group can organize any graph family's elements.
      // The profile still decides which semantic nodes it can contain.
      if (kind === 'note' || kind === 'group') return true;
      if (!mixed(type, mixedView)) return registry[type].nodes.includes(kind);
      return mixedViewNotation.nodes.includes(kind) && available.some(family =>
        registry[family].nodes.includes(kind) && (!mixedStateKinds.includes(kind) || family === 'state'));
    },
    allowsEdge(type, kind, mixedView) {
      if (kind === 'annotation') return true;
      if (!mixed(type, mixedView)) return registry[type].edges.includes(kind);
      return mixedViewNotation.edges.includes(kind) && available.some(family => registry[family].edges.includes(kind));
    },
  };
}

const backends: { readonly [V in SupportedUmlVersion]: UmlBackend<V> } = {
  '1.4': backend(umlProfiles['1.4'], legacyRules, legacyNotation),
  '1.5': backend(umlProfiles['1.5'], { ...legacyRules, compositeUpper: 'exactly-one' }, legacyNotation),
  '2.4.1': backend(umlProfiles['2.4.1'], uml2Rules),
  '2.5': backend(umlProfiles['2.5'], uml2Rules),
  '2.5.1': backend(umlProfiles['2.5.1'], uml2Rules),
};

export function isSupportedUmlVersion(version: string): version is SupportedUmlVersion {
  return (supportedUmlVersions as readonly string[]).includes(version);
}

export function getUmlBackend<V extends SupportedUmlVersion>(version: V): UmlBackend<V> {
  if (!isSupportedUmlVersion(version)) throw new RangeError(`Unsupported UML version "${version}".`);
  return backends[version];
}
