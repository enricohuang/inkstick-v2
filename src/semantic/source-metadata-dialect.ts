import type { MetamodelDefinition, MetamodelLiteral } from './catalog.js';

/** Source encodings stay independent of the UML release. */
export type MetamodelSourceDialect = 'uml-xmi' | 'cmof-2.0-xmi2.1';

export function cmofSuperclassReferences(definition: MetamodelDefinition): readonly string[] {
  return definition.references?.superClass ?? definition.sourceAttributes?.superClass?.split(/\s+/u).filter(Boolean) ?? [];
}

export function cmofMetadataBound(
  definition: MetamodelDefinition,
  field: 'lowerValue' | 'upperValue',
  invalid: (message: string) => never,
): number | '*' {
  const value = definition.facts?.[field === 'lowerValue' ? 'lower' : 'upper'];
  // The UML 2.3 merged source uses CMOF attributes. OMG MOF 2.0
  // §§12.2 and 14.2 supply default bounds when those attributes are absent.
  if (value === undefined) return 1;
  if (field === 'upperValue' && value === '*') return '*';
  const bound = Number(value);
  if (!/^[0-9]+$/u.test(value) || !Number.isSafeInteger(bound)) {
    return invalid('Invalid native CMOF multiplicity attribute.');
  }
  return bound;
}

export function cmofDeclaredDefault(definition: MetamodelDefinition): MetamodelLiteral | undefined {
  const value = definition.sourceAttributes?.default ?? definition.facts?.default;
  if (value === undefined) return undefined;
  return { field: 'default', kind: 'cmof-lexical-default', value, sourceId: definition.id, references: {} };
}
