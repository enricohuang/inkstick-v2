import { types } from 'node:util';
import { z } from 'zod';
import { getUmlMetamodelCatalog } from './catalog.js';
import { nativePrimitiveTypesLibrary } from './primitive-types.js';
import {
  SemanticDataError,
  type SemanticDiagnosticCategory,
  type UmlModelAtom,
  type UmlModelResource,
} from './resources.js';
import type { AuthoringProfileApplicationDraft } from './native-authoring-profile-applications.js';
import type {
  NativeAuthoringBinding,
  NativeAuthoringOrigin,
  NativeAuthoringReference,
  NativeAuthoringSource,
  NativeAuthoringStereotypeInstanceBinding,
  NativeUmlAuthoringOptions,
} from './native-authoring-types.js';
import type { UmlModelIdentity } from './ownership.js';
export const authoringSourceSchema = z.strictObject({
  name: z.string().optional(),
  offset: z.number().int().nonnegative().optional(),
  line: z.number().int().positive().optional(),
  column: z.number().int().positive().optional(),
  endOffset: z.number().int().nonnegative().optional(),
});
export const authoringAliasSchema = z
  .string()
  .min(1)
  .max(256)
  .refine(
    (s) => s.trim() !== '' && !s.includes('::'),
    'Use a nonblank local alias without the :: scope separator.',
  );
export const authoringReferenceSchema = z.union([
  z.string().min(1).max(8000),
  z.strictObject({ alias: z.string().min(1).max(8000), resource: z.string().optional() }),
]);
export interface AuthoringNode {
  id: string;
  metaclass: string;
  properties: Record<string, UmlModelAtom[]>;
}
/** Encode each lexical scope and alias into an injective XML-safe ID. */
export const authoringId = (scope: readonly string[], prefix = 'n') =>
  prefix +
  '_' +
  scope
    .map((s) =>
      Array.from({ length: s.length }, (_, i) =>
        s.charCodeAt(i).toString(16).padStart(4, '0'),
      ).join(''),
    )
    .join('z');
export class NativeAuthoringContext {
  readonly nodes: AuthoringNode[] = [];
  readonly byId = new Map<string, AuthoringNode>();
  readonly aliases: NativeAuthoringBinding[] = [];
  readonly origins: NativeAuthoringOrigin[] = [];
  readonly libraries: UmlModelResource[] = [];
  readonly pending: (() => void)[] = [];
  readonly profileApplications: AuthoringProfileApplicationDraft[] = [];
  readonly stereotypeApplications: NativeAuthoringStereotypeInstanceBinding[] = [];
  readonly symbols = new Map<string, NativeAuthoringBinding[]>();
  readonly catalog = getUmlMetamodelCatalog('2.5.1');
  readonly max: number;
  get used() {
    return this.budget.used;
  }
  resource = '';
  expandedProfiles = false;
  constructor(
    readonly options: NativeUmlAuthoringOptions,
    readonly budget = { used: 0 },
  ) {
    this.max = options.maxAuthoringSteps ?? 100000;
    if (!Number.isSafeInteger(this.max) || this.max < 1)
      this.fail(
        'malformed-transport',
        'native-authoring-options',
        '/options/maxAuthoringSteps',
        'Use a positive safe-integer authoring allowance.',
      );
  }
  spend(amount = 1) {
    if ((this.budget.used += amount) > this.max)
      this.fail(
        'inconclusive',
        'native-authoring-budget',
        '/options/maxAuthoringSteps',
        'The shared declaration/backing/reference/view authoring allowance was exhausted.',
      );
  }
  fail(
    category: SemanticDiagnosticCategory,
    code: string,
    path: string,
    message: string,
    source?: NativeAuthoringSource,
  ): never {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        path,
        message,
        hint:
          code === 'native-authoring-budget'
            ? 'Increase maxAuthoringSteps or reduce the declaration/view batch;exhaustion returns no workspace.'
            : 'Use explicit declared aliases,configured primitive Types,exact scalar values and supported declarative fields;no workspace was returned.',
        ...(source
          ? { source }
          : {
              ...(this.options.sourceName ? { source: { name: this.options.sourceName } } : {}),
            }),
      },
    ]);
  }
  passive(input: unknown, path = '', stack = new Set<object>(), depth = 0): void {
    this.spend();
    if (typeof input === 'string') {
      this.spend(input.length);
      return;
    }
    if (
      input === null ||
      typeof input === 'boolean' ||
      (typeof input === 'number' && Number.isFinite(input))
    )
      return;
    if (!input || typeof input !== 'object')
      this.fail(
        'malformed-transport',
        'native-authoring-passive-data',
        path,
        'Authoring accepts passive data,not functions,symbols or undefined values.',
      );
    if (depth > 32)
      this.fail(
        'inconclusive',
        'native-authoring-depth',
        path,
        'Authoring data exceeds32nested levels.',
      );
    if (types.isProxy(input))
      this.fail('malformed-transport', 'native-authoring-passive-data', path, 'Proxy objects are outside passive authoring data.');
    if (stack.has(input))
      this.fail(
        'malformed-transport',
        'native-authoring-cycle',
        path,
        'Authoring input cannot contain an object cycle.',
      );
    if (
      !Array.isArray(input) &&
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))
    )
      this.fail(
        'malformed-transport',
        'native-authoring-passive-data',
        path,
        'Authoring objects need a plain data prototype.',
      );
    stack.add(input);
    for (const key of Reflect.ownKeys(input)) {
      if (Array.isArray(input) && key === 'length') continue;
      if (typeof key !== 'string')
        this.fail(
          'malformed-transport',
          'native-authoring-passive-data',
          path,
          'Symbol keys are not authoring data.',
        );
      const descriptor = Object.getOwnPropertyDescriptor(input, key)!;
      if (!('value' in descriptor))
        this.fail(
          'malformed-transport',
          'native-authoring-passive-data',
          path + '/' + key,
          'Executable getters and setters are not authoring data.',
        );
      if (descriptor.enumerable)
        this.passive(
          descriptor.value,
          path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1'),
          stack,
          depth + 1,
        );
    }
    stack.delete(input);
  }
  parse<T>(schema: z.ZodType<T>, input: unknown, path: string): T {
    const result = schema.safeParse(input);
    if (!result.success)
      this.fail(
        'malformed-transport',
        'native-authoring-shape',
        path,
        result.error.issues.map((i) => i.path.join('.') + ': ' + i.message).join('; '),
      );
    return result.data!;
  }
  node(
    id: string,
    metaclass: string,
    path: string,
    source?: NativeAuthoringSource,
    role?: string,
  ) {
    this.spend(id.length + 1);
    if (this.byId.has(id))
      this.fail(
        'invalid-model',
        'native-authoring-identity-collision',
        path,
        'Generated native identity is already owned.',
        source,
      );
    const node: AuthoringNode = { id, metaclass, properties: {} };
    this.byId.set(id, node);
    this.nodes.push(node);
    this.origins.push({
      element: { resource: this.resource, ref: id },
      path,
      ...(source ? { source } : {}),
      ...(role ? { role } : {}),
    });
    return node;
  }
  declare(
    scope: readonly string[],
    alias: string,
    metaclass: string,
    path: string,
    source?: NativeAuthoringSource,
  ) {
    const full = [...scope, alias],
      name = full.join('::');
    if ((this.symbols.get(name) ?? []).some((b) => b.element.resource === this.resource))
      this.fail(
        'invalid-model',
        'native-authoring-duplicate-alias',
        path + '/alias',
        'A declaration already owns the alias ' + name,
        source,
      );
    const n = this.node(authoringId(full), metaclass, path, source),
      binding = {
        alias: name,
        element: { resource: this.resource, ref: n.id },
        metaclass,
        path,
        ...(source ? { source } : {}),
      };
    this.aliases.push(binding);
    this.symbols.set(name, [...(this.symbols.get(name) ?? []), binding]);
    return n;
  }
  primitives() {
    const library = nativePrimitiveTypesLibrary('2.5.1');
    this.libraries.push(library.resource);
    for (const [name, element] of Object.entries(library.types))
      for (const alias of [name, 'PrimitiveTypes::' + name]) {
        this.spend(alias.length + 1);
        const binding = { alias, element, metaclass: 'PrimitiveType', path: '/primitiveTypes' };
        this.aliases.push(binding);
        this.symbols.set(alias, [...(this.symbols.get(alias) ?? []), binding]);
      }
  }
  resolve(
    ref: NativeAuthoringReference,
    scope: readonly string[],
    path: string,
    kind?: string,
    source?: NativeAuthoringSource,
  ): NativeAuthoringBinding {
    this.spend();
    const alias = typeof ref === 'string' ? ref : ref.alias,
      resource = typeof ref === 'string' ? undefined : ref.resource;
    const prefixes = alias.includes('::')
      ? [[]]
      : Array.from({ length: scope.length + 1 }, (_, i) => scope.slice(0, scope.length - i));
    for (const prefix of prefixes) {
      const candidates = (this.symbols.get([...prefix, alias].join('::')) ?? []).filter(
        (b) => !resource || b.element.resource === resource,
      );
      this.spend(candidates.length);
      if (candidates.length > 1)
        this.fail(
          'invalid-model',
          'native-authoring-ambiguous-reference',
          path,
          'Alias ' +
            alias +
            ' selects multiple qualified declarations;qualify its resource or namespace.',
          source,
        );
      if (candidates.length === 1) {
        const b = candidates[0]!;
        if (kind && !this.catalog.isSubtypeOf(b.metaclass, kind))
          this.fail(
            'invalid-model',
            'native-authoring-reference-kind',
            path,
            'Alias ' + alias + ' denotes ' + b.metaclass + ',not a native ' + kind + '.',
            source,
          );
        return b;
      }
    }
    this.fail(
      'unresolved-resource',
      'native-authoring-unknown-reference',
      path,
      'No declaration or configured primitive owns alias ' + alias + '.',
      source,
    );
  }
  ref(identity: UmlModelIdentity): UmlModelAtom {
    return identity.resource === this.resource
      ? { ref: identity.ref }
      : { resource: identity.resource, ref: identity.ref };
  }
  attach(owner: AuthoringNode, field: string, child: AuthoringNode) {
    this.spend();
    (owner.properties[field] ??= []).push({ ref: child.id });
  }
  authored(binding: NativeAuthoringBinding, path: string): AuthoringNode {
    const n =
      binding.element.resource === this.resource
        ? this.byId.get(binding.element.ref)
        : undefined;
    if (!n)
      this.fail(
        'invalid-model',
        'native-authoring-external-owner',
        path,
        'New contained declarations require an authored owner.',
      );
    return n;
  }
  scalar(node: AuthoringNode, spec: object, keys: readonly string[]) {
    for (const key of keys) {
      const value = (spec as Record<string, unknown>)[key];
      if (value !== undefined) node.properties[key] = [value as string | boolean];
    }
  }
}
