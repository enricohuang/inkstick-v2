import type { NativeExpandedProfileTarget } from './expanded-profile-library.js';
import type { UmlModelIdentity } from './ownership.js';
import type { UmlModelWorkspace } from './workspace.js';

export interface NativeAuthoringSource {
  readonly name?: string;
  readonly offset?: number;
  readonly line?: number;
  readonly column?: number;
  readonly endOffset?: number;
}
export type NativeAuthoringReference =
  | string
  | { readonly alias: string; readonly resource?: string };
export interface NativeAuthoringNamed {
  readonly alias: string;
  readonly name?: string;
  readonly source?: NativeAuthoringSource;
}
export type NativeAuthoringLiteral = (
  | { readonly kind: 'String'; readonly value: string }
  | { readonly kind: 'Boolean'; readonly value: boolean }
  | { readonly kind: 'Integer' | 'Real'; readonly value: string }
  | { readonly kind: 'UnlimitedNatural'; readonly value: string }
  | { readonly kind: 'Null' }
) & { readonly type?: NativeAuthoringReference; readonly source?: NativeAuthoringSource };
export interface NativeAuthoringEnumerationDefault {
  readonly kind: 'Enumeration';
  readonly literal: NativeAuthoringReference;
  readonly type?: NativeAuthoringReference;
  readonly source?: NativeAuthoringSource;
}
export interface NativeAuthoringTyped extends NativeAuthoringNamed {
  readonly type?: NativeAuthoringReference;
  readonly lower?: string | number;
  readonly upper?: string | number;
  readonly isOrdered?: boolean;
  readonly isUnique?: boolean;
  readonly default?: NativeAuthoringLiteral | NativeAuthoringEnumerationDefault;
}
export interface NativeAuthoringAttribute extends NativeAuthoringTyped {
  readonly visibility?: 'public' | 'private' | 'protected' | 'package';
  readonly isStatic?: boolean;
  readonly isReadOnly?: boolean;
  readonly isDerived?: boolean;
  readonly isDerivedUnion?: boolean;
  readonly isLeaf?: boolean;
  readonly subsets?: readonly NativeAuthoringReference[];
  readonly redefines?: readonly NativeAuthoringReference[];
}
export interface NativeAuthoringParameter extends NativeAuthoringTyped {
  readonly direction?: 'in' | 'out' | 'inout' | 'return';
  readonly isStream?: boolean;
  readonly isException?: boolean;
  readonly effect?: 'create' | 'read' | 'update' | 'delete';
}
export interface NativeAuthoringOperation extends NativeAuthoringNamed {
  readonly visibility?: NativeAuthoringAttribute['visibility'];
  readonly isStatic?: boolean;
  readonly isAbstract?: boolean;
  readonly isQuery?: boolean;
  readonly isLeaf?: boolean;
  readonly redefines?: readonly NativeAuthoringReference[];
  readonly parameters?: readonly NativeAuthoringParameter[];
}
export interface NativeAuthoringClassifier extends NativeAuthoringNamed {
  readonly kind: 'class' | 'interface' | 'datatype' | 'primitive-type' | 'enumeration';
  readonly visibility?: NativeAuthoringAttribute['visibility'];
  readonly isAbstract?: boolean;
  readonly isLeaf?: boolean;
  readonly isFinalSpecialization?: boolean;
  readonly attributes?: readonly NativeAuthoringAttribute[];
  readonly operations?: readonly NativeAuthoringOperation[];
  readonly literals?: readonly NativeAuthoringNamed[];
  readonly template?: NativeAuthoringClassifierTemplate;
}
type NativeAuthoringTemplateFormal =
  | {
      readonly alias: string;
      readonly source?: NativeAuthoringSource;
      readonly kind?: never;
      readonly element: Pick<
        NativeAuthoringClassifier,
        'kind' | 'alias' | 'name' | 'source' | 'isAbstract'
      >;
      readonly allowSubstitutable?: boolean;
      readonly constrainingClassifiers?: readonly NativeAuthoringReference[];
      readonly default?: NativeAuthoringReference;
    }
  | {
      readonly kind: 'value';
      readonly alias: string;
      readonly source?: NativeAuthoringSource;
      readonly element: NativeAuthoringNamed & {
        readonly literal: NativeAuthoringLiteral & { readonly type: NativeAuthoringReference };
      };
      readonly default?: NativeAuthoringLiteral & { readonly type: NativeAuthoringReference };
    };
export interface NativeAuthoringClassifierTemplate {
  readonly alias: string;
  readonly source?: NativeAuthoringSource;
  readonly parameters: readonly NativeAuthoringTemplateFormal[];
  readonly extendedSignatures?: readonly NativeAuthoringReference[];
  readonly parameterOrder?: readonly NativeAuthoringReference[];
}
export interface NativeAuthoringTemplateBinding {
  readonly kind: 'template-binding';
  readonly alias: string;
  readonly source?: NativeAuthoringSource;
  readonly bound: NativeAuthoringReference;
  readonly signature: NativeAuthoringReference;
  readonly substitutions?: readonly {
    readonly alias: string;
    readonly source?: NativeAuthoringSource;
    readonly formal: NativeAuthoringReference;
    readonly actual: NativeAuthoringReference;
  }[];
}
export interface NativeAuthoringPackage extends NativeAuthoringNamed {
  readonly kind: 'package';
  readonly visibility?: NativeAuthoringAttribute['visibility'];
  readonly declarations?: readonly NativeAuthoringDeclaration[];
}
export interface NativeAuthoringAssociationEnd extends NativeAuthoringAttribute {
  readonly type: NativeAuthoringReference;
  readonly owner?: NativeAuthoringReference;
  readonly qualifiers?: readonly NativeAuthoringAttribute[];
  readonly navigable?: boolean;
  readonly aggregation?: 'none' | 'shared' | 'composite';
}
export interface NativeAuthoringAssociation extends NativeAuthoringNamed {
  readonly kind: 'association';
  readonly ends: readonly NativeAuthoringAssociationEnd[];
}
export interface NativeAuthoringAssociationClass
  extends Omit<NativeAuthoringClassifier, 'kind'> {
  readonly kind: 'association-class';
  readonly ends: readonly NativeAuthoringAssociationEnd[];
}
export interface NativeAuthoringGeneralization extends NativeAuthoringNamed {
  readonly kind: 'generalization';
  readonly specific: NativeAuthoringReference;
  readonly general: NativeAuthoringReference;
}
export interface NativeAuthoringRealization extends NativeAuthoringNamed {
  readonly kind: 'interface-realization';
  readonly implementing: NativeAuthoringReference;
  readonly contract: NativeAuthoringReference;
}
export interface NativeAuthoringStereotype extends NativeAuthoringNamed {
  readonly name: string;
  readonly visibility?: NativeAuthoringAttribute['visibility'];
  readonly isAbstract?: boolean;
  readonly generalizations?: readonly (Omit<NativeAuthoringNamed, 'name'> & {
    readonly general: NativeAuthoringReference;
  })[];
  readonly extensions?: readonly (NativeAuthoringNamed & {
    readonly target: NativeExpandedProfileTarget;
    readonly baseAlias: string;
    readonly baseLower?: 0 | 1;
    readonly required?: boolean;
  })[];
  readonly tags?: readonly NativeAuthoringAttribute[];
}
export interface NativeAuthoringProfile extends NativeAuthoringNamed {
  readonly kind: 'profile';
  readonly name: string;
  readonly namespace: string;
  readonly visibility?: 'public' | 'private';
  readonly nestedProfiles?: readonly NativeAuthoringProfile[];
  readonly imports?: readonly NativeAuthoringProfileImport[];
  readonly stereotypes: readonly NativeAuthoringStereotype[];
  readonly enumerations?: readonly (NativeAuthoringNamed & {
    readonly name: string;
    readonly literals: readonly (NativeAuthoringNamed & { readonly name: string })[];
  })[];
}
export type NativeAuthoringProfileImport = Omit<NativeAuthoringNamed, 'name'> & {
  readonly target: NativeAuthoringReference;
  readonly visibility?: 'public' | 'private';
} & (
  | { readonly kind: 'package-import' }
  | { readonly kind: 'element-import'; readonly as?: string }
);
export type NativeAuthoringTagValue =
  | string
  | boolean
  | { readonly integer: string }
  | { readonly real: string }
  | { readonly unlimited: '*' }
  | { readonly element: NativeAuthoringReference };
export interface NativeAuthoringStereotypeInstance extends Omit<NativeAuthoringNamed, 'name'> {
  readonly stereotype: NativeAuthoringReference;
  readonly base: NativeAuthoringReference;
  readonly baseProperties: readonly NativeAuthoringReference[];
  readonly values?: readonly {
    readonly property: NativeAuthoringReference;
    readonly values: readonly NativeAuthoringTagValue[];
  }[];
}
export interface NativeAuthoringProfileApplication extends Omit<NativeAuthoringNamed, 'name'> {
  readonly kind: 'profile-application';
  readonly package: NativeAuthoringReference;
  readonly profile: NativeAuthoringReference;
  readonly isStrict?: boolean;
  readonly instances?: readonly NativeAuthoringStereotypeInstance[];
}
export interface NativeAuthoringPin extends Omit<NativeAuthoringTyped, 'default'> {
  readonly isControl?: boolean;
  readonly isControlType?: boolean;
}
export interface NativeAuthoringOpaqueValue {
  readonly kind: 'Opaque';
  readonly body: readonly string[];
  readonly languages?: readonly string[];
  readonly type?: NativeAuthoringReference;
  readonly source?: NativeAuthoringSource;
}
export type NativeAuthoringActivityNode =
  | (NativeAuthoringNamed & {
      readonly kind:
        | 'initial'
        | 'activity-final'
        | 'flow-final'
        | 'decision'
        | 'merge'
        | 'fork'
        | 'join';
      readonly decisionInputFlow?: NativeAuthoringReference;
    })
  | (NativeAuthoringNamed & {
      readonly kind: 'central-buffer' | 'activity-parameter';
      readonly type?: NativeAuthoringReference;
      readonly isControlType?: boolean;
      readonly parameter?: NativeAuthoringReference;
    })
  | (NativeAuthoringNamed & {
      readonly kind: 'opaque-action';
      readonly body?: readonly string[];
      readonly languages?: readonly string[];
      readonly inputs?: readonly NativeAuthoringPin[];
      readonly outputs?: readonly NativeAuthoringPin[];
    });
export interface NativeAuthoringActivity extends NativeAuthoringNamed {
  readonly kind: 'activity';
  readonly parameters?: readonly NativeAuthoringParameter[];
  readonly nodes: readonly NativeAuthoringActivityNode[];
  readonly flows: readonly (NativeAuthoringNamed & {
    readonly kind: 'control-flow' | 'object-flow';
    readonly sourceNode: NativeAuthoringReference;
    readonly targetNode: NativeAuthoringReference;
    readonly guard?:
      | NativeAuthoringLiteral
      | NativeAuthoringEnumerationDefault
      | NativeAuthoringOpaqueValue;
  })[];
  readonly partitions?: readonly (NativeAuthoringNamed & {
    readonly nodes?: readonly NativeAuthoringReference[];
    readonly edges?: readonly NativeAuthoringReference[];
  })[];
}
export interface NativeAuthoringOpaqueBehavior extends NativeAuthoringNamed {
  readonly body?: readonly string[];
  readonly languages?: readonly string[];
}
export interface NativeAuthoringTrigger extends NativeAuthoringNamed {
  readonly event: NativeAuthoringReference;
}
export interface NativeAuthoringStateTransition extends NativeAuthoringNamed {
  readonly sourceNode: NativeAuthoringReference;
  readonly targetNode: NativeAuthoringReference;
  readonly transitionKind?: 'external' | 'internal' | 'local';
  readonly triggers?: readonly NativeAuthoringTrigger[];
  readonly effect?: NativeAuthoringOpaqueBehavior;
  readonly guard?: NativeAuthoringNamed & {
    readonly specification: NativeAuthoringLiteral | NativeAuthoringOpaqueValue;
  };
}
export type NativeAuthoringStateVertex =
  | (NativeAuthoringNamed & {
      readonly kind: 'state';
      readonly regions?: readonly NativeAuthoringStateRegion[];
      readonly entry?: NativeAuthoringOpaqueBehavior;
      readonly exit?: NativeAuthoringOpaqueBehavior;
      readonly doActivity?: NativeAuthoringOpaqueBehavior;
      readonly deferrableTriggers?: readonly NativeAuthoringTrigger[];
    })
  | (NativeAuthoringNamed & { readonly kind: 'final-state' })
  | (NativeAuthoringNamed & {
      readonly kind: 'pseudostate';
      readonly pseudostateKind?:
        | 'initial'
        | 'choice'
        | 'junction'
        | 'fork'
        | 'join'
        | 'shallowHistory'
        | 'deepHistory';
    });
export interface NativeAuthoringStateRegion extends NativeAuthoringNamed {
  readonly vertices: readonly NativeAuthoringStateVertex[];
  readonly transitions: readonly NativeAuthoringStateTransition[];
}
export interface NativeAuthoringStateMachine extends NativeAuthoringNamed {
  readonly kind: 'state-machine';
  readonly regions: readonly NativeAuthoringStateRegion[];
}
export interface NativeAuthoringAnyReceiveEvent extends NativeAuthoringNamed {
  readonly kind: 'any-receive-event';
}
export interface NativeAuthoringInteractionValue extends NativeAuthoringNamed {
  readonly value:
    | NativeAuthoringLiteral
    | NativeAuthoringEnumerationDefault
    | NativeAuthoringOpaqueValue;
}
export type NativeAuthoringInteractionFragment =
  | (NativeAuthoringNamed & {
      readonly kind: 'state-invariant';
      readonly covered: NativeAuthoringReference;
      readonly invariant: NativeAuthoringNamed & {
        readonly specification: NativeAuthoringInteractionValue;
      };
    })
  | (NativeAuthoringNamed & {
      readonly kind: 'message-occurrence' | 'destruction-occurrence' | 'execution-occurrence';
      readonly covered: NativeAuthoringReference;
      readonly execution?: NativeAuthoringReference;
    })
  | (NativeAuthoringNamed & {
      readonly kind: 'behavior-execution' | 'action-execution';
      readonly covered: NativeAuthoringReference;
      readonly start: NativeAuthoringReference;
      readonly finish: NativeAuthoringReference;
      readonly behavior?: NativeAuthoringReference;
      readonly action?: NativeAuthoringReference;
    })
  | (NativeAuthoringNamed & {
      readonly kind: 'interaction-use';
      readonly covered: readonly NativeAuthoringReference[];
      readonly refersTo: NativeAuthoringReference;
      readonly arguments?: readonly NativeAuthoringInteractionValue[];
    })
  | (NativeAuthoringNamed & {
      readonly kind: 'combined-fragment';
      readonly operator: 'alt' | 'opt' | 'loop' | 'par';
      readonly covered: readonly NativeAuthoringReference[];
      readonly operands: readonly (NativeAuthoringNamed & {
        readonly covered: readonly NativeAuthoringReference[];
        readonly fragments: readonly NativeAuthoringInteractionFragment[];
        readonly guard?: NativeAuthoringNamed & {
          readonly specification: NativeAuthoringInteractionValue;
        };
      })[];
    });
export interface NativeAuthoringInteraction extends NativeAuthoringNamed {
  readonly kind: 'interaction';
  readonly lifelines: readonly (NativeAuthoringNamed & {
    readonly represents?: NativeAuthoringReference;
    readonly selector?: NativeAuthoringInteractionValue;
  })[];
  readonly fragments: readonly NativeAuthoringInteractionFragment[];
  readonly messages: readonly (NativeAuthoringNamed & {
    readonly messageSort?:
      | 'synchCall'
      | 'asynchCall'
      | 'asynchSignal'
      | 'reply'
      | 'createMessage'
      | 'deleteMessage';
    readonly send?: NativeAuthoringReference;
    readonly receive?: NativeAuthoringReference;
    readonly signature?: NativeAuthoringReference;
    readonly arguments?: readonly NativeAuthoringInteractionValue[];
  })[];
  readonly orderings?: readonly (NativeAuthoringNamed & {
    readonly before: NativeAuthoringReference;
    readonly after: NativeAuthoringReference;
  })[];
}
export type NativeAuthoringTemporalDeclaration =
  | (NativeAuthoringNamed & {
      readonly kind: 'time-observation';
      readonly event: NativeAuthoringReference;
      readonly firstEvent?: boolean;
    })
  | (NativeAuthoringNamed & {
      readonly kind: 'duration-observation';
      readonly events: readonly NativeAuthoringReference[];
      readonly firstEvents?: readonly boolean[];
    })
  | (NativeAuthoringNamed & {
      readonly kind: 'time-expression' | 'duration-expression';
      readonly expression?: NativeAuthoringInteractionValue;
      readonly observations?: readonly NativeAuthoringReference[];
    })
  | (NativeAuthoringNamed & {
      readonly kind: 'time-constraint';
      readonly events: readonly NativeAuthoringReference[];
      readonly firstEvent?: boolean;
      readonly interval: NativeAuthoringTemporalInterval;
    })
  | (NativeAuthoringNamed & {
      readonly kind: 'duration-constraint';
      readonly events: readonly NativeAuthoringReference[];
      readonly firstEvents?: readonly boolean[];
      readonly interval: NativeAuthoringTemporalInterval;
    });
export interface NativeAuthoringTemporalInterval extends NativeAuthoringNamed {
  readonly minimum: NativeAuthoringReference;
  readonly maximum: NativeAuthoringReference;
}
export interface NativeAuthoringTimingView {
  readonly version: 1;
  readonly unit: string;
  readonly window: { readonly from: string; readonly to: string };
  readonly lifelineOrder?: readonly NativeAuthoringReference[];
  readonly samples: readonly {
    readonly id: string;
    readonly element: NativeAuthoringReference;
    readonly at: string;
    readonly boundary?: 'start' | 'finish';
  }[];
  readonly segments?: readonly {
    readonly id: string;
    readonly lifeline: NativeAuthoringReference;
    readonly invariant: NativeAuthoringReference;
    readonly from: string;
    readonly to: string;
  }[];
  readonly constraints?: readonly {
    readonly element: NativeAuthoringReference;
    readonly from: string;
    readonly to?: string;
  }[];
  readonly observations?: readonly {
    readonly element: NativeAuthoringReference;
    readonly from: string;
    readonly to?: string;
  }[];
  readonly messages?: readonly {
    readonly element: NativeAuthoringReference;
    readonly send: string;
    readonly receive: string;
  }[];
}
export type NativeAuthoringDeclaration =
  | NativeAuthoringPackage
  | NativeAuthoringClassifier
  | NativeAuthoringAssociation
  | NativeAuthoringAssociationClass
  | NativeAuthoringGeneralization
  | NativeAuthoringRealization
  | NativeAuthoringTemplateBinding
  | NativeAuthoringProfile
  | NativeAuthoringProfileApplication
  | NativeAuthoringActivity
  | NativeAuthoringStateMachine
  | NativeAuthoringAnyReceiveEvent
  | NativeAuthoringInteraction
  | NativeAuthoringTemporalDeclaration;

export interface NativeAuthoringEndSelector {
  readonly end: NativeAuthoringReference;
  readonly occurrence: string;
}
export interface NativeAuthoringView {
  readonly id: string;
  readonly kind: 'class' | 'activity' | 'state' | 'sequence' | 'timing';
  readonly timingView?: NativeAuthoringTimingView;
  readonly interactionView?: {
    readonly version: 1;
    readonly lifelineOrder?: readonly NativeAuthoringReference[];
    readonly linearizations?: readonly {
      readonly scope: NativeAuthoringReference;
      readonly fragments: readonly NativeAuthoringReference[];
    }[];
  };
  readonly title?: string;
  readonly occurrences: readonly {
    readonly alias: string;
    readonly element: NativeAuthoringReference;
    readonly parent?: string;
    readonly hidden?: boolean;
    readonly associationEnds?: readonly [NativeAuthoringEndSelector, NativeAuthoringEndSelector];
    readonly associationEndBindings?: readonly NativeAuthoringEndSelector[];
  }[];
}
export interface NativeUmlWorkspaceDeclaration {
  readonly umlVersion: '2.5.1';
  readonly resource: string;
  readonly name?: string;
  readonly modelAlias?: string;
  /** Explicitly load the existing dated native primitive library and its aliases. */
  readonly primitiveTypes?: boolean;
  readonly declarations: readonly NativeAuthoringDeclaration[];
  readonly views?: readonly NativeAuthoringView[];
}
export interface NativeUmlResourcesDeclaration {
  readonly umlVersion: '2.5.1';
  readonly primitiveTypes?: boolean;
  readonly resources: readonly Omit<
    NativeUmlWorkspaceDeclaration,
    'umlVersion' | 'primitiveTypes' | 'views'
  >[];
  readonly views?: readonly NativeAuthoringView[];
}
export interface NativeUmlAuthoringOptions {
  readonly completeProfileApplications?: boolean;
  readonly maxAuthoringSteps?: number;
  readonly maxReferenceFacts?: number;
  readonly maxClassifierSteps?: number;
  readonly maxTemplateBindings?: number;
  readonly sourceName?: string;
}
export interface NativeAuthoringBinding {
  readonly alias: string;
  readonly element: UmlModelIdentity;
  readonly metaclass: string;
  readonly path: string;
  readonly source?: NativeAuthoringSource;
}
export interface NativeAuthoringOrigin {
  readonly element: UmlModelIdentity;
  readonly path: string;
  readonly role?: string;
  readonly source?: NativeAuthoringSource;
}
export interface NativeAuthoringStereotypeInstanceBinding {
  readonly alias: string;
  readonly instance: UmlModelIdentity;
  readonly stereotype: UmlModelIdentity;
  readonly path: string;
  readonly source?: NativeAuthoringSource;
}
export interface NativeUmlAuthoringResult {
  readonly format: 'inkstick.native-authoring-result';
  readonly version: 1;
  readonly workspace: UmlModelWorkspace;
  readonly aliases: readonly NativeAuthoringBinding[];
  readonly origins: readonly NativeAuthoringOrigin[];
  readonly stereotypeApplications?: readonly NativeAuthoringStereotypeInstanceBinding[];
  readonly work: { readonly maxAuthoringSteps: number; readonly usedAuthoringSteps: number };
  readonly fullModelValidation: false;
}

export interface NativeAuthoringReconciliationBase {
  readonly workspace: UmlModelWorkspace;
  readonly aliases: readonly NativeAuthoringBinding[];
  readonly origins?: readonly NativeAuthoringOrigin[];
  readonly stereotypeApplications?: readonly NativeAuthoringStereotypeInstanceBinding[];
}
export interface NativeAuthoringAliasDecision {
  readonly alias: NativeAuthoringReference;
  readonly previous: NativeAuthoringReference;
}
export interface NativeUmlReconciliationOptions extends NativeUmlAuthoringOptions {
  readonly bindings?: readonly NativeAuthoringAliasDecision[];
  readonly instanceBindings?: readonly NativeAuthoringAliasDecision[];
  readonly remove?: readonly NativeAuthoringReference[];
  readonly removeInstances?: readonly NativeAuthoringReference[];
  readonly removeViews?: readonly string[];
}
export interface NativeUmlReconciliationResult extends NativeUmlAuthoringResult {
  readonly reconciliation: {
    readonly reused: readonly UmlModelIdentity[];
    readonly created: readonly UmlModelIdentity[];
    readonly removed: readonly UmlModelIdentity[];
    readonly reusedInstances: readonly UmlModelIdentity[];
    readonly removedInstances: readonly UmlModelIdentity[];
    readonly retainedViews: readonly string[];
    readonly genericWorkspaceAdmission: true;
    readonly allBehavioralFacetsValidated: false;
    readonly uuidReconciliation: false;
  };
}
