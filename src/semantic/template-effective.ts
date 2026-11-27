import { nativeWorkConsumer } from './native-work.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { NativeStoredPropertyIndex } from './properties.js';
import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import { NativeReferenceRelations } from './relations.js';
import { NativeClassifierIndex } from './classifiers.js';
import { NativeInstanceIndex } from './instances.js';
import { NativeAssociationIndex } from './associations.js';
import { NativePropertyIndex } from './property-rules.js';
import { NativeOperationIndex } from './operations.js';
import { NativeCallActionIndex } from './calls.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import { immutableData } from './immutable.js';
import {
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
} from './resources.js';
import { templateTransferFragments, type NativeTemplateTransfer } from './template-transfer.js';
export interface NativeTemplateEffectiveViolation {
  readonly binding: UmlModelIdentity;
  readonly boundElement: UmlModelIdentity;
  readonly source?: UmlModelIdentity;
  readonly copy?: UmlModelIdentity;
  readonly effectiveDiagnostic: SemanticDiagnostic;
  readonly diagnostic: SemanticDiagnostic;
}
export interface NativeTemplateEffectiveReport {
  readonly status: 'pass-facet' | 'partial' | 'invalid' | 'inconclusive' | 'not-run';
  readonly bindings: number;
  readonly checked: number;
  readonly unavailable: readonly {
    readonly binding: UmlModelIdentity;
    readonly diagnostics: readonly SemanticDiagnostic[];
  }[];
  readonly violations: readonly NativeTemplateEffectiveViolation[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly blockedBy: readonly SemanticDiagnostic[];
  readonly boundaryRewrites: readonly {
    readonly binding: UmlModelIdentity;
    readonly copy: UmlModelIdentity;
    readonly property: string;
  }[];
  readonly fullEffectiveTemplateValidation: false;
  readonly fullTemplateExpansionSemantics: false;
  readonly fullModelValidation: false;
}
export interface TemplateEffectiveCandidate {
  readonly model: UmlModelDocument;
  readonly boundaryRewrites: readonly string[];
  readonly fragmentBoundaryRewrites: readonly {
    readonly copy: UmlModelIdentity;
    readonly property: string;
  }[];
}
/** UML 2.5.1 §§7.3.3.4 and 9.3.3.1 require evaluation of the copied contents.
 * Reanchor each copied root for facet validation in a temporary Package. */
export function templateEffectiveCandidate(
  document: UmlModelDocument,
  transfer: NativeTemplateTransfer,
  options: { readonly intermediateGeneral?: boolean; readonly consumeWork?: () => void } = {},
): TemplateEffectiveCandidate {
  const consumeWork = nativeWorkConsumer(options.consumeWork);
  const catalog = getUmlMetamodelCatalog(document.umlVersion),
    bound = document.resources
      .find((r) => {
        consumeWork?.();
        return r.uri === transfer.boundElement.resource;
      })!
      .elements.find((e) => {
        consumeWork?.();
        return e.id === transfer.boundElement.ref;
      })!;
  const unavailable = (code: string, message: string): never => {
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code,
        path: '/templateTransfer',
        resourceUri: transfer.boundElement.resource,
        elementId: transfer.boundElement.ref,
        message,
        hint: 'Keep the required complete expansion/boundary interpretation open;this evaluation context is never a stored expansion.',
      },
    ]);
  };
  const boundaryRewrites: string[] = [],
    fragmentBoundaryRewrites: { copy: UmlModelIdentity; property: string }[] = [],
    resources = [...document.resources];
  for (const fragment of templateTransferFragments(transfer)) {
    consumeWork?.();
    const root = fragment.resource.elements.find((e) => {
      consumeWork?.();
      return e.id === fragment.root.ref;
    })!;
    if (
      !catalog.isSubtypeOf(root.metaclass, 'Classifier') ||
      !catalog.isSubtypeOf(bound.metaclass, 'Classifier')
    )
      unavailable(
        'template-effective-root-kind-unavailable',
        'Effective facet validation currently requires Classifier source and bound roots.',
      );
    if (catalog.isSubtypeOf(root.metaclass, 'Behavior')) {
      const source = new NativeReferenceRelations(document, { consumeWork });
      if (
        source.referenceSet(fragment.template, 'context').length ||
        source.referenceSet(fragment.template, 'specification').length
      )
        unavailable(
          'template-effective-behavior-context-unavailable',
          'A contextual or method Behavior needs its native bound ownership/context interpretation;an anonymous Package context cannot establish effective validity.',
        );
    }
    for (const e of fragment.resource.elements) {
      consumeWork?.();
      if (
        e.properties.qualifiedName !== undefined ||
        (e.id === root.id && e.properties.redefinitionContext !== undefined)
      )
        unavailable(
          'template-effective-derived-boundary-unavailable',
          'Stored qualified-name or root redefinition-context assertions require an unimplemented boundary interpretation.',
        );
    }
    const intermediate = options.intermediateGeneral || fragment !== transfer,
      properties = Object.fromEntries(
        Object.entries(root.properties).filter(([name]) => {
          consumeWork?.();
          const p = catalog.property(root.metaclass, name),
            ownership =
              p.definition.id === 'Element-owner' ||
              p.definition.id === 'NamedElement-namespace' ||
              (!p.composite && p.opposites.some((id) => catalog.propertyById(id).composite)),
            anonymous = intermediate && name === 'name';
          if (ownership || anonymous) {
            fragmentBoundaryRewrites.push({ copy: fragment.root, property: name });
            if (fragment === transfer) boundaryRewrites.push(name);
          }
          return !ownership && !anonymous;
        }),
      );
    const packageRef = { resource: fragment.resource.uri, ref: 'effective-package' },
      realization = { resource: fragment.resource.uri, ref: 'effective-realization' };
    const elements: UmlModelElement[] = [
      {
        id: packageRef.ref,
        metaclass: 'Package',
        properties: {
          name: ['Effective template evaluation'],
          packagedElement: intermediate ? [fragment.root] : [fragment.root, realization],
        },
      },
      ...fragment.resource.elements.map((e) => {
        consumeWork?.();
        return e.id === root.id ? { ...e, properties } : e;
      }),
      ...(intermediate
        ? []
        : [
            {
              id: realization.ref,
              metaclass: 'Realization',
              properties: { client: [fragment.root], supplier: [transfer.boundElement] },
            },
          ]),
    ];
    resources.push({ uri: fragment.resource.uri, elements });
  }
  return immutableData({ model: { ...document, resources }, boundaryRewrites, fragmentBoundaryRewrites });
}
/** Reuse native facet validators. Rechecking only core Template rules here
 * lets the temporary graph include the original binding without re-expanding it. */
export function validateTemplateCandidateFacets(
  document: UmlModelDocument,
  options: {
    readonly maxSteps: number;
    readonly maxReferenceFacts: number;
    readonly consumeWork?: () => void;
  },
  coreTemplates: (classifiers: NativeClassifierIndex) => readonly SemanticDiagnostic[],
): readonly SemanticDiagnostic[] {
  const consumeWork = nativeWorkConsumer(options.consumeWork);
  const diagnostics: SemanticDiagnostic[] = [],
    attempt = (f: () => void) => {
      try {
        f();
      } catch (e) {
        if (!(e instanceof SemanticDataError)) throw e;
        diagnostics.push(...e.diagnostics);
      }
    };
  let relations: NativeReferenceRelations | undefined, classifiers: NativeClassifierIndex | undefined;
  attempt(() => new NativeStoredPropertyIndex(document, { consumeWork }).assertStoredProperties());
  attempt(() => {
    new NativeOwnershipIndex(document, { consumeWork });
  });
  attempt(() => {
    relations = new NativeReferenceRelations(document, {
      maxFacts: options.maxReferenceFacts,
      consumeWork,
    });
  });
  if (!relations) return immutableData(diagnostics);
  attempt(() => {
    classifiers = new NativeClassifierIndex(relations!, { maxSteps: options.maxSteps, consumeWork });
  });
  if (!classifiers) return immutableData(diagnostics);
  attempt(() => {
    diagnostics.push(...classifiers!.inspectFeatures().diagnostics);
  });
  attempt(() => {
    diagnostics.push(...new NativeInstanceIndex(classifiers!, { consumeWork }).inspect().diagnostics);
  });
  attempt(() => {
    diagnostics.push(
      ...new NativeAssociationIndex(classifiers!, { maxSteps: options.maxSteps, consumeWork }).inspect()
        .diagnostics,
    );
  });
  attempt(() => {
    diagnostics.push(
      ...new NativePropertyIndex(relations!, { maxSteps: options.maxSteps, consumeWork }).inspect()
        .diagnostics,
    );
  });
  attempt(() => {
    diagnostics.push(
      ...new NativeOperationIndex(relations!, {
        maxSteps: options.maxSteps,
        consumeIndexWork: consumeWork,
      }).inspect().diagnostics,
    );
  });
  attempt(() => {
    const calls = new NativeCallActionIndex(classifiers!, { maxSteps: options.maxSteps, consumeWork });
    diagnostics.push(...calls.inspect().diagnostics, ...calls.ports.inspect().diagnostics);
  });
  const catalog = getUmlMetamodelCatalog(document.umlVersion),
    multiplicity = new NativeMultiplicityIndex(document, { consumeWork });
  for (const r of document.resources)
    for (const e of r.elements) {
      consumeWork?.();
      if (catalog.isSubtypeOf(e.metaclass, 'MultiplicityElement'))
        attempt(() => {
          diagnostics.push(...multiplicity.inspect({ resource: r.uri, ref: e.id }).diagnostics);
        });
    }
  attempt(() => {
    diagnostics.push(...coreTemplates(classifiers!));
  });
  return immutableData([...new Map(diagnostics.map((d) => [JSON.stringify(d), d])).values()]);
}
