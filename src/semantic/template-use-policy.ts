import type { MetamodelProperty, UmlMetamodelCatalog } from './catalog.js';
/** Selected native ordinary-use roles under UML7.3.3.1;not every reference is a use. */
export const nativeOrdinaryTemplateUsePropertyIds = Object.freeze([
  'Generalization-general',
  'InstanceSpecification-classifier',
  'CallOperationAction-operation',
  'CallBehaviorAction-behavior',
  'CreateObjectAction-classifier',
  'ReadExtentAction-classifier',
  'ReadIsClassifiedObjectAction-classifier',
  'ReclassifyObjectAction-newClassifier',
  'ReclassifyObjectAction-oldClassifier',
  'BroadcastSignalAction-signal',
  'SendSignalAction-signal',
  'CallEvent-operation',
  'SignalEvent-signal',
  'ClearAssociationAction-association',
  'ReduceAction-reducer',
  'UnmarshallAction-unmarshallType',
  'CollaborationUse-type',
  'Include-addition',
  'Extend-extendedCase',
  'InteractionUse-refersTo',
  'BehaviorExecutionSpecification-behavior',
  'State-submachine',
  'OpaqueExpression-behavior',
] as const);
const selected = new Set<string>(nativeOrdinaryTemplateUsePropertyIds);
/** Resolve exact source identity and explicit redefinition ancestry,not role spelling. */
export function ordinaryTemplateUseRole(
  property: MetamodelProperty,
  catalog: UmlMetamodelCatalog,
  spend: () => void,
): string | undefined {
  if (selected.has(property.definition.id)) {
    spend();
    return property.definition.id;
  }
  const pending = [...property.redefines],
    seen = new Set<string>();
  while (pending.length) {
    spend();
    const id = pending.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    if (selected.has(id)) return id;
    pending.push(...catalog.propertyById(id).redefines);
  }
  return undefined;
}
