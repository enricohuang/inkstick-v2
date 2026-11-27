import { z } from 'zod';
import { nativeProfileLibraries, nativeProfileTargets } from './profile-library.js';
import {
  semanticAtomSchema,
  semanticReferenceSchema,
  semanticResourceUriSchema,
  parseUmlModelJson,
  SemanticDataError,
  type UmlModelElement,
  type UmlModelResource,
  type UmlModelAtom,
} from './resources.js';

const named = { id: z.string().min(1), name: z.string().min(1) };
export const nativeProfileDefinitionSchema = z
  .object({
    uri: semanticResourceUriSchema,
    id: z.string().min(1),
    name: z.string().min(1),
    namespace: semanticResourceUriSchema,
    stereotypes: z.array(
      z
        .object({
          ...named,
          extends: z.enum(nativeProfileTargets),
          tags: z
            .array(
              z
                .object({
                  ...named,
                  type: semanticReferenceSchema,
                  lower: z.string().regex(/^\d+$/).optional(),
                  upper: z.union([z.literal('*'), z.string().regex(/^\d+$/)]).optional(),
                  ordered: z.boolean().optional(),
                  unique: z.boolean().optional(),
                  default: semanticAtomSchema.optional(),
                })
                .strict(),
            )
            .optional(),
        })
        .strict(),
    ),
    enumerations: z
      .array(z.object({ ...named, literals: z.array(z.object(named).strict()).min(1) }).strict())
      .optional(),
  })
  .strict();
export type NativeProfileDefinition = z.input<typeof nativeProfileDefinitionSchema>;

/** Author flat Profile definitions and explicit references from UML 2.5.1 §12.3.3. */
export function createNativeUmlProfile(input: NativeProfileDefinition): UmlModelResource {
  const parsed = nativeProfileDefinitionSchema.safeParse(input);
  if (!parsed.success)
    throw new SemanticDataError(
      parsed.error.issues.map((i) => ({
        severity: 'error',
        category: 'malformed-transport',
        code: 'profile-definition-shape',
        path: '/' + i.path.map((p) => String(p).replaceAll('~', '~0').replaceAll('/', '~1')).join('/'),
        message: i.message,
        hint: 'Use a flat profile with stable IDs, namespace and Class/Property extensions.',
      })),
    );
  const p = parsed.data,
    library = nativeProfileLibraries(),
    elements: UmlModelElement[] = [];
  const generated = (...parts: string[]) => '@profile/' + [p.id, ...parts].map(encodeURIComponent).join('/');
  const add = (id: string, metaclass: string, properties: UmlModelElement['properties']) =>
    elements.push({ id, metaclass, properties });
  const targets = [...new Set(p.stereotypes.map((s) => s.extends))];
  const metamodelImport = generated('metamodel'),
    primitiveImport = generated('primitives');
  // UML 2.5.1 §12.4.7.4 defines metamodelReference as a subset of packageImport.
  // When the superset is explicit, it includes both reference roles.
  add(p.id, 'Profile', {
    name: [p.name],
    URI: [p.namespace],
    metamodelReference: [{ ref: metamodelImport }],
    packageImport: [{ ref: metamodelImport }, { ref: primitiveImport }],
    metaclassReference: targets.map((t) => ({ ref: generated('import', t) })),
    packagedElement: [
      ...p.stereotypes.flatMap((s) => [{ ref: s.id }, { ref: generated(s.id, 'extension') }]),
      ...(p.enumerations ?? []).map((e) => ({ ref: e.id })),
    ],
  });
  add(metamodelImport, 'PackageImport', {
    importedPackage: [{ ref: '_0', resource: library.metamodel.uri }],
  });
  add(primitiveImport, 'PackageImport', {
    importedPackage: [{ ref: '_0', resource: library.primitives.resource.uri }],
  });
  for (const target of targets)
    add(generated('import', target), 'ElementImport', { importedElement: [library.metaclasses[target]] });
  for (const s of p.stereotypes) {
    const extension = generated(s.id, 'extension'),
      end = generated(s.id, 'end'),
      base = generated(s.id, 'base');
    add(s.id, 'Stereotype', {
      name: [s.name],
      visibility: ['public'],
      isAbstract: [false],
      ownedAttribute: [{ ref: base }, ...(s.tags ?? []).map((t) => ({ ref: t.id }))],
    });
    add(base, 'Property', {
      name: ['base_' + s.extends],
      type: [library.metaclasses[s.extends]],
      association: [{ ref: extension }],
    });
    add(extension, 'Extension', { memberEnd: [{ ref: base }, { ref: end }], ownedEnd: [{ ref: end }] });
    // UML 2.5.1 §12.4.2.6 gives ExtensionEnd.lowerBound() a zero default.
    // The owned ExtensionEnd connects the Stereotype to the metaclass base Property.
    add(end, 'ExtensionEnd', {
      name: ['extension_' + s.name],
      type: [{ ref: s.id }],
      aggregation: ['composite'],
    });
    for (const tag of s.tags ?? []) {
      const properties: Record<string, UmlModelAtom[]> = { name: [tag.name], type: [tag.type] };
      if (tag.ordered !== undefined) properties.isOrdered = [tag.ordered];
      if (tag.unique !== undefined) properties.isUnique = [tag.unique];
      if (tag.lower !== undefined) {
        const id = generated(tag.id, 'lower');
        properties.lowerValue = [{ ref: id }];
        add(id, 'LiteralInteger', { value: [{ integer: tag.lower }] });
      }
      if (tag.upper !== undefined) {
        const id = generated(tag.id, 'upper');
        properties.upperValue = [{ ref: id }];
        add(id, 'LiteralUnlimitedNatural', {
          value: [tag.upper === '*' ? { unlimited: '*' } : { integer: tag.upper }],
        });
      }
      if (tag.default !== undefined) {
        const id = generated(tag.id, 'default'),
          primitive =
            tag.type.resource === library.primitives.resource.uri &&
            Object.hasOwn(library.primitives.types, tag.type.ref);
        if (tag.type.resource === library.metamodel.uri)
          throw new SemanticDataError([
            {
              severity: 'error',
              category: 'unsupported-capability',
              code: 'unsupported-profile-default',
              path: '/stereotypes',
              message: 'Reference defaults are outside the literal primitive/enum default subset.',
              hint: 'Omit the reference default and supply explicit instance values.',
            },
          ]);
        properties.defaultValue = [{ ref: id }];
        add(
          id,
          primitive ? 'Literal' + tag.type.ref : 'InstanceValue',
          primitive ? { value: [tag.default] } : { instance: [tag.default] },
        );
      }
      add(tag.id, 'Property', properties);
    }
  }
  for (const e of p.enumerations ?? []) {
    add(e.id, 'Enumeration', { name: [e.name], ownedLiteral: e.literals.map((l) => ({ ref: l.id })) });
    for (const l of e.literals) add(l.id, 'EnumerationLiteral', { name: [l.name] });
  }
  return parseUmlModelJson({
    format: 'inkstick.uml-model',
    version: 1,
    umlVersion: '2.5.1',
    resources: [{ uri: p.uri, elements }],
  }).resources[0]!;
}
