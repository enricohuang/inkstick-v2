import { z } from 'zod';
import { semanticResourceUriSchema } from './resources.js';
import {
  NativeAuthoringContext,
  authoringAliasSchema,
  authoringReferenceSchema,
  authoringSourceSchema,
  type AuthoringNode,
} from './native-authoring-context.js';
import { named, visibility, attribute, authorTypedMember } from './native-authoring-members.js';
import {
  nativeExpandedProfileLibraries,
  nativeExpandedProfileTargets,
} from './expanded-profile-library.js';

const extension = z.strictObject({
  ...named,
  target: z.enum(nativeExpandedProfileTargets),
  baseAlias: authoringAliasSchema,
  baseLower: z.union([z.literal(0), z.literal(1)]).optional(),
  required: z.boolean().optional(),
});
const stereotype = z.strictObject({
  ...named,
  name: z.string().min(1).max(8000),
  visibility,
  isAbstract: z.boolean().optional(),
  generalizations: z
    .array(
      z.strictObject({
        alias: authoringAliasSchema,
        source: authoringSourceSchema.optional(),
        general: authoringReferenceSchema,
      }),
    )
    .max(256)
    .optional(),
  extensions: z.array(extension).max(256).optional(),
  tags: z.array(attribute).max(10000).optional(),
});
const importVisibility = z.enum(['public', 'private']).optional();
const importFields = {
  alias: authoringAliasSchema,
  source: authoringSourceSchema.optional(),
  target: authoringReferenceSchema,
  visibility: importVisibility,
};
const profileImport = z.discriminatedUnion('kind', [
  z.strictObject({ ...importFields, kind: z.literal('package-import') }),
  z.strictObject({ ...importFields, kind: z.literal('element-import'), as: z.string().min(1).max(8000).optional() }),
]);
const profile = z.strictObject({
  ...named,
  kind: z.literal('profile'),
  name: z.string().min(1).max(8000),
  namespace: semanticResourceUriSchema,
  visibility: importVisibility,
  imports: z.array(profileImport).max(10000).optional(),
  nestedProfiles: z.array(z.unknown()).max(10000).optional(),
  stereotypes: z.array(stereotype).max(10000),
  enumerations: z
    .array(
      z.strictObject({
        ...named,
        name: z.string().min(1).max(8000),
        literals: z
          .array(z.strictObject({ ...named, name: z.string().min(1).max(8000) }))
          .max(10000),
      }),
    )
    .max(10000)
    .optional(),
});

function libraries(c: NativeAuthoringContext) {
  const library = nativeExpandedProfileLibraries();
  c.expandedProfiles = true;
  for (const resource of library.resources) {
    if (!c.libraries.some((existing) => existing.uri === resource.uri))
      c.libraries.push(resource);
  }
  for (const [prefix, identities, metaclass] of [
    ['UML', library.metaclasses, 'Class'],
    ['ProfilePrimitiveTypes', library.primitives.types, 'PrimitiveType'],
  ] as const) {
    for (const [name, element] of Object.entries(identities)) {
      const alias = prefix + '::' + name;
      const prior = c.symbols.get(alias) ?? [];
      if (
        prior.some(
          (binding) =>
            binding.element.resource === element.resource &&
            binding.element.ref === element.ref,
        )
      )
        continue;
      c.spend(alias.length + 1);
      const binding = { alias, element, metaclass, path: '/profileLibraries' };
      c.aliases.push(binding);
      c.symbols.set(alias, [...prior, binding]);
    }
  }
  return library;
}

/**
 * Each candidate Extension connects its actual Stereotype-owned base Property
 * to an Extension-owned ExtensionEnd. UML 2.5.1 §§12.3.3.6–7 and 12.4.9.6
 * define those roles and the separate rule for active base values on instances.
 */
export function authorNativeProfile(
  c: NativeAuthoringContext,
  input: unknown,
  scope: readonly string[],
  path: string,
  owner?: AuthoringNode,
): void {
  const s = c.parse(profile, input, path);
  const library = libraries(c);
  const p = c.declare(scope, s.alias, 'Profile', path, s.source);
  const full = [...scope, s.alias];
  c.scalar(p, s, ['name', 'visibility']);
  p.properties.URI = [s.namespace];
  if (owner) c.attach(owner, 'packagedElement', p);
  const metamodel = c.node(
    p.id + '_metamodel',
    'PackageImport',
    path,
    s.source,
    'metamodel-import',
  );
  metamodel.properties.importedPackage = [{ resource: library.metamodel.uri, ref: '_0' }];
  c.attach(p, 'packageImport', metamodel);
  c.attach(p, 'metamodelReference', metamodel);
  const primitives = c.node(
    p.id + '_primitives',
    'PackageImport',
    path,
    s.source,
    'profile-primitive-import',
  );
  primitives.properties.importedPackage = [
    { resource: library.primitives.resource.uri, ref: '_0' },
  ];
  c.attach(p, 'packageImport', primitives);
  for (const [index, declaration] of (s.imports ?? []).entries()) {
    const at = path + '/imports/' + index;
    const packageImport = declaration.kind === 'package-import';
    const imported = c.declare(full, declaration.alias, packageImport ? 'PackageImport' : 'ElementImport', at, declaration.source);
    c.scalar(imported, declaration, ['visibility']);
    if (declaration.kind === 'element-import' && declaration.as !== undefined) {
      imported.properties.alias = [declaration.as];
    }
    c.attach(p, packageImport ? 'packageImport' : 'elementImport', imported);
    c.pending.push(() => {
      const target = c.resolve(declaration.target, full, at + '/target',
        packageImport ? 'Package' : 'PackageableElement', declaration.source);
      if (!packageImport && !['Profile', 'Stereotype'].includes(target.metaclass)) {
        c.fail('unsupported-capability', 'native-authoring-profile-import-target', at + '/target',
          'Expanded Profile ElementImport authoring accepts an actual Profile or Stereotype.', declaration.source);
      }
      imported.properties[packageImport ? 'importedPackage' : 'importedElement'] = [c.ref(target.element)];
    });
  }
  const targets = new Set(
    s.stereotypes.flatMap((stereotype) =>
      (stereotype.extensions ?? []).map((extension) => extension.target),
    ),
  );
  for (const target of targets) {
    const imported = c.node(
      p.id + '_import_' + target,
      'ElementImport',
      path,
      s.source,
      'metaclass-import',
    );
    imported.properties.importedElement = [library.metaclasses[target]];
    c.attach(p, 'metaclassReference', imported);
  }
  for (const [i, enumeration] of (s.enumerations ?? []).entries()) {
    const at = path + '/enumerations/' + i;
    const n = c.declare(full, enumeration.alias, 'Enumeration', at, enumeration.source);
    c.scalar(n, enumeration, ['name']);
    c.attach(p, 'packagedElement', n);
    for (const [j, literal] of enumeration.literals.entries()) {
      const l = c.declare(
        [...full, enumeration.alias],
        literal.alias,
        'EnumerationLiteral',
        at + '/literals/' + j,
        literal.source,
      );
      c.scalar(l, literal, ['name']);
      c.attach(n, 'ownedLiteral', l);
    }
  }
  for (const [i, stereotype] of s.stereotypes.entries()) {
    const at = path + '/stereotypes/' + i;
    const n = c.declare(full, stereotype.alias, 'Stereotype', at, stereotype.source);
    const local = [...full, stereotype.alias];
    c.scalar(n, stereotype, ['name', 'visibility', 'isAbstract']);
    c.attach(p, 'packagedElement', n);
    for (const [j, generalization] of (stereotype.generalizations ?? []).entries()) {
      const gp = at + '/generalizations/' + j;
      const g = c.declare(
        local,
        generalization.alias,
        'Generalization',
        gp,
        generalization.source,
      );
      c.attach(n, 'generalization', g);
      c.pending.push(() => {
        g.properties.general = [
          c.ref(
            c.resolve(
              generalization.general,
              full,
              gp + '/general',
              'Stereotype',
              generalization.source,
            ).element,
          ),
        ];
      });
    }
    for (const [j, tag] of (stereotype.tags ?? []).entries())
      authorTypedMember(c, n, local, tag, 'Property', 'ownedAttribute', at + '/tags/' + j);
    for (const [j, extension] of (stereotype.extensions ?? []).entries()) {
      const ep = at + '/extensions/' + j;
      const e = c.declare(local, extension.alias, 'Extension', ep, extension.source);
      c.scalar(e, extension, ['name']);
      c.attach(p, 'packagedElement', e);
      const { node: base } = authorTypedMember(
        c,
        n,
        local,
        {
          alias: extension.baseAlias,
          name: 'base_' + extension.target,
          type: 'UML::' + extension.target,
          ...(extension.baseLower === undefined ? {} : { lower: extension.baseLower }),
          source: extension.source,
        },
        'Property',
        'ownedAttribute',
        ep + '/baseAlias',
      );
      base.properties.association = [{ ref: e.id }];
      const end = c.node(e.id + '_end', 'ExtensionEnd', ep, extension.source, 'extension-end');
      end.properties.type = [{ ref: n.id }];
      end.properties.aggregation = ['composite'];
      c.attach(e, 'memberEnd', base);
      c.attach(e, 'memberEnd', end);
      c.attach(e, 'ownedEnd', end);
      if (extension.required !== undefined) {
        const lower = c.node(
          end.id + '_lower',
          'LiteralInteger',
          ep + '/required',
          extension.source,
          'extension-lower',
        );
        lower.properties.value = [{ integer: extension.required ? '1' : '0' }];
        c.attach(end, 'lowerValue', lower);
      }
    }
  }
  for (const [i, child] of (s.nestedProfiles ?? []).entries()) {
    c.spend();
    authorNativeProfile(c, child, full, path + '/nestedProfiles/' + i, p);
  }
}
