import { getUmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { nativePrimitiveTypesLibrary } from './primitive-types.js';
import type { UmlModelResource } from './resources.js';

export const nativeProfileTargets = immutableData(['Class', 'Property'] as const);
export type NativeProfileTarget = typeof nativeProfileTargets[number];

export function projectNativeProfileLibraries<const Target extends string>(targets: readonly Target[]) {
  const catalog = getUmlMetamodelCatalog('2.5.1');
  const source = catalog.sources.find(entry => entry.name === 'UML')!;
  const uri = source.url.replace(/^https:/, 'http:');
  const root = catalog.definition('_0');
  const definitions = targets.map(id => catalog.metaclass(id));
  const packages = [...new Set(definitions.map(definition => definition.owner!))];
  // UML 2.5.1 §§12.3.3.3 and 12.3.3.5 use actual metamodel and metaclass
  // references. Project their dated UML.xmi identities into the loaded model.
  const metamodel: UmlModelResource = {
    uri,
    elements: [
      { id: root.id, metaclass: 'Package', properties: { name: [root.facts!.name!], URI: [root.facts!.URI!], packagedElement: packages.map(ref => ({ ref })) } },
      ...packages.map(id => ({
        id, metaclass: 'Package', properties: {
          name: [catalog.definition(id).facts!.name!],
          packagedElement: definitions.filter(definition => definition.owner === id).map(definition => ({ ref: definition.id })),
        },
      })),
      ...definitions.map(definition => ({ id: definition.id, metaclass: 'Class', properties: { name: [definition.facts!.name!] } })),
    ],
  };
  // The Profile carrier uses the 20131001 library from OMG ptc/13-08-17
  // while the loaded Profile document retains its native UML 2.5.1 edition.
  const primitives = { ...nativePrimitiveTypesLibrary('2.5'), umlVersion: '2.5.1' as const };
  const metaclasses = {} as Record<Target, { readonly resource: string; readonly ref: string }>;
  for (const ref of targets) metaclasses[ref] = { ref, resource: uri };
  return immutableData({ metamodel, primitives, source, resources: [metamodel, primitives.resource], metaclasses });
}

export function nativeProfileLibraries() {
  return projectNativeProfileLibraries(nativeProfileTargets);
}
