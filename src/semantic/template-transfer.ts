import { createHash } from 'node:crypto';
import { immutableData } from './immutable.js';
import type { NativeTemplateBinding } from './templates.js';
import type { UmlModelIdentity } from './ownership.js';
import {
  readSemanticJson,
  semanticReferenceSchema,
  SemanticDataError,
  type UmlModelAtom,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelResource,
  type UmlModelReference,
} from './resources.js';
export interface NativeTemplateFragment {
  readonly template: UmlModelIdentity;
  readonly root: UmlModelIdentity;
  readonly complete: boolean;
  readonly formalOrder: NativeTemplateBinding['formalOrder'];
  readonly resource: UmlModelResource;
  readonly copies: readonly { readonly source: UmlModelIdentity; readonly copy: UmlModelIdentity }[];
  readonly removed: readonly {
    readonly source: UmlModelIdentity;
    readonly copy: UmlModelIdentity;
    readonly reason: 'bound-formal' | 'empty-signature';
  }[];
  readonly actuals: NativeTemplateBinding['parameters'];
}
export interface NativeTemplateMethodFragment extends NativeTemplateFragment {
  readonly operation: UmlModelIdentity;
  readonly parameterCorrespondence: readonly {
    readonly operationFormal: UmlModelIdentity;
    readonly methodFormal: UmlModelIdentity;
  }[];
}
export interface NativeTemplateTransfer extends NativeTemplateFragment {
  readonly format: 'inkstick.uml-template-transfer';
  readonly version: 1;
  readonly umlVersion: UmlModelDocument['umlVersion'];
  readonly status: 'constructed-transfer';
  readonly appliedSteps: readonly [1, 3, 4] | readonly [1, 2, 3, 4];
  readonly binding: UmlModelIdentity;
  readonly boundElement: UmlModelIdentity;
  readonly equivalentGenerals?: readonly NativeTemplateFragment[];
  readonly equivalentMethods?: readonly NativeTemplateMethodFragment[];
  readonly canonicalModel: false;
  readonly fullTemplateExpansionSemantics: false;
  readonly fullModelValidation: false;
  readonly explicitRealizationPublication: 'required-unimplemented';
}
export interface TemplateTransferProjection {
  readonly signature?: UmlModelIdentity;
  readonly parameters: NativeTemplateBinding['parameters'];
  readonly formalOrder: NativeTemplateBinding['formalOrder'];
}
export interface TemplateMethodProjection extends TemplateTransferProjection {
  readonly correspondence: NativeTemplateMethodFragment['parameterCorrespondence'];
}
export const templateTransferFragments = (
  transfer: NativeTemplateTransfer,
): readonly NativeTemplateFragment[] => [
  transfer,
  ...(transfer.equivalentGenerals ?? []),
  ...(transfer.equivalentMethods ?? []),
];
export interface TemplateTransferNode {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
export interface TemplateTransferAccess {
  node(id: UmlModelIdentity): TemplateTransferNode;
  resolve(atom: { readonly resource?: string; readonly ref: string }, from: string): UmlModelIdentity;
  owned(id: UmlModelIdentity): readonly UmlModelIdentity[];
  refs(id: UmlModelIdentity, field: string): readonly UmlModelIdentity[];
  is(id: UmlModelIdentity, type: string): boolean;
  template(id: UmlModelIdentity): boolean;
  project(
    template: UmlModelIdentity,
    environment: TemplateTransferProjection,
  ): TemplateTransferProjection;
  projectMethod(
    method: UmlModelIdentity,
    environment: TemplateTransferProjection,
  ): TemplateMethodProjection;
  readonly maxContexts: number;
  limit(id: UmlModelIdentity, message: string): Error;
  spend(): void;
  unsupported(id: UmlModelIdentity, field: string, code: string, message: string): Error;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
/** UML 2.5.1 §7.3.3.4 steps 1–4 for a single binding.
 * The result records copied identities and removals in an isolated resource. */
export function buildNativeTemplateTransfer(
  document: UmlModelDocument,
  binding: NativeTemplateBinding,
  access: TemplateTransferAccess,
  options: { readonly classifierIntermediate?: boolean } = {},
): NativeTemplateTransfer {
  const one = (id: UmlModelIdentity, field: string) => access.refs(id, field)[0]!,
    bound = one(binding.binding, 'boundElement'),
    template = one(binding.signature, 'template');
  const unsupported = (id: UmlModelIdentity, field: string, code: string, message: string): never => {
    throw access.unsupported(id, field, code, message);
  };
  const bindings = access.refs(bound, 'templateBinding');
  if (
    !options.classifierIntermediate &&
    (bindings.length !== 1 || access.owned(bound).some((id) => key(id) !== key(binding.binding)))
  )
    unsupported(
      bound,
      'templateBinding',
      'template-transfer-kind-combination-required',
      'Multiple bindings or local bound-element contents require the native kind-specific combination stage.',
    );
  interface Frame {
    template: UmlModelIdentity;
    projection: TemplateTransferProjection;
    source: Map<string, UmlModelIdentity>;
    copies: Map<string, UmlModelIdentity>;
    removed: Map<string, 'bound-formal' | 'empty-signature'>;
    uri: string;
    generals: Map<string, Frame>;
    methods: Map<string, Frame>;
    methodFor?: Frame;
    correspondence?: NativeTemplateMethodFragment['parameterCorrespondence'];
  }
  const frames = new Map<string, Frame>(),
    queue: Frame[] = [],
    occupied = new Set(document.resources.map((r) => r.uri));
  const add = (id: UmlModelIdentity, projection: TemplateTransferProjection): Frame => {
    const ready = frames.get(key(id));
    if (ready) return ready;
    if (frames.size >= access.maxContexts)
      throw access.limit(
        binding.binding,
        'Equivalent template interpretation exceeds its ' +
          access.maxContexts +
          '-context limit;no partial transfer was published.',
      );
    if (access.refs(id, 'templateBinding').length)
      unsupported(
        id,
        'templateBinding',
        'template-transfer-source-binding-combination-required',
        'The source template also has bindings;its effective contents require native combination before this transfer.',
      );
    const source = new Map<string, UmlModelIdentity>(),
      pending = [id];
    for (let at = 0; at < pending.length; at++) {
      access.spend();
      const next = pending[at]!,
        k = key(next);
      if (source.has(k)) continue;
      source.set(k, next);
      pending.push(...access.owned(next));
    }
    let uri =
      key(id) === key(template)
        ? 'urn:inkstick:template-transfer:' +
          digest(JSON.stringify([document.umlVersion, binding.binding.resource, binding.binding.ref]))
        : 'urn:inkstick:template-equivalent:' +
          digest(
            JSON.stringify([
              document.umlVersion,
              binding.binding.resource,
              binding.binding.ref,
              id.resource,
              id.ref,
            ]),
          );
    while (occupied.has(uri)) {
      access.spend();
      uri += ':copy';
    }
    occupied.add(uri);
    const ordered = [...source.values()].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)),
      copies = new Map(ordered.map((id) => [key(id), { resource: uri, ref: 'copy-' + digest(key(id)) }]));
    const frame: Frame = {
      template: id,
      projection,
      source: new Map(ordered.map((id) => [key(id), id])),
      copies,
      removed: new Map(),
      uri,
      generals: new Map(),
      methods: new Map(),
    };
    frames.set(key(id), frame);
    queue.push(frame);
    return frame;
  };
  const root = add(template, {
    signature: binding.signature,
    parameters: binding.parameters,
    formalOrder: binding.formalOrder,
  });
  for (let at = 0; at < queue.length; at++) {
    const f = queue[at]!;
    access.spend();
    for (const entry of f.projection.parameters) {
      access.spend();
      if (
        entry.actual &&
        access.is(entry.actual, 'TemplateableElement') &&
        access.refs(entry.actual, 'templateBinding').length
      )
        unsupported(
          binding.binding,
          'parameterSubstitution',
          'template-transfer-equivalent-actual-required',
          'An actual with its own bindings requires an equivalent bound-element interpretation before substitution.',
        );
    }
    if (access.is(f.template, 'Operation'))
      for (const method of access.refs(f.template, 'method')) {
        access.spend();
        if (!access.template(method))
          unsupported(
            method,
            'ownedTemplateSignature',
            'template-transfer-method-template-required',
            'A method of this template Operation needs a corresponding template interpretation.',
          );
        const projection = access.projectMethod(method, f.projection),
          m = add(method, projection);
        if (m.methodFor && m.methodFor !== f)
          unsupported(
            method,
            'specification',
            'template-transfer-method-context-required',
            'A method occurs in distinct Operation binding contexts;no unique equivalent specification can be published.',
          );
        m.methodFor = f;
        m.correspondence = projection.correspondence;
        f.methods.set(key(method), m);
      }
    if (access.is(f.template, 'Classifier'))
      for (const g of access.refs(f.template, 'generalization'))
        for (const general of access.refs(g, 'general')) {
          access.spend();
          if (access.template(general))
            f.generals.set(key(g), add(general, access.project(general, f.projection)));
        }
  }
  // One source element cannot receive two different copy identities in
  // this transfer. Cross-context lookups need a single unambiguous target.
  const sourceOwners = new Map<string, Frame>(),
    allCopies = new Map<string, UmlModelIdentity>();
  for (const f of queue)
    for (const [id, source] of f.source) {
      access.spend();
      if (sourceOwners.has(id))
        unsupported(
          source,
          '',
          'template-transfer-overlapping-context-required',
          'An owned source element occurs in multiple equivalent copy contexts;its contextual binding interpretation remains required.',
        );
      sourceOwners.set(id, f);
      allCopies.set(id, f.copies.get(id)!);
    }
  for (const f of queue) {
    if (f.generals.size)
      for (const name of ['general', 'superClass', 'member', 'inheritedMember'])
        if (access.node(f.template).element.properties[name] !== undefined)
          unsupported(
            f.template,
            name,
            'template-transfer-general-boundary-assertion-required',
            'Stored derived parent/member assertions need an explicit equivalent-general boundary interpretation.',
          );
    const remove = (start: UmlModelIdentity, reason: 'bound-formal' | 'empty-signature') => {
      const pending = [start];
      for (let at = 0; at < pending.length; at++) {
        access.spend();
        const id = pending[at]!,
          k = key(id);
        if (f.removed.has(k)) continue;
        f.removed.set(k, reason);
        pending.push(...access.owned(id));
      }
    };
    for (const entry of f.projection.parameters) {
      const declaringSignature = one(entry.formal, 'signature'),
        declaringTemplate = one(declaringSignature, 'template'),
        owner = frames.get(key(declaringTemplate));
      if (!owner || !owner.source.has(key(entry.formal)))
        unsupported(
          binding.signature,
          'parameter',
          'template-transfer-inherited-formal-equivalence-required',
          'The inherited formal has no declaring template in this root-general equivalent graph.',
        );
      if (
        entry.origin !== 'unbound' &&
        f.projection.signature &&
        key(declaringSignature) === key(f.projection.signature)
      )
        remove(entry.formal, 'bound-formal');
    }
    if (f.projection.signature && f.projection.parameters.every((e) => e.origin !== 'unbound'))
      remove(f.projection.signature, 'empty-signature');
  }
  const eliminated = new Set(
    queue.flatMap((f) => [...f.removed.keys()].map((id) => key(f.copies.get(id)!))),
  );
  const fragment = (f: Frame): NativeTemplateFragment => {
    const elements: UmlModelElement[] = [],
      retained: { source: UmlModelIdentity; copy: UmlModelIdentity }[] = [],
      deleted: {
        source: UmlModelIdentity;
        copy: UmlModelIdentity;
        reason: 'bound-formal' | 'empty-signature';
      }[] = [],
      substitutions = new Map(
        f.projection.parameters.map((p) => [
          key(p.parameteredElement),
          p.actual ?? allCopies.get(key(p.parameteredElement))!,
        ]),
      );
    for (const [id, source] of f.source) {
      access.spend();
      const copy = f.copies.get(id)!,
        reason = f.removed.get(id);
      if (reason) {
        deleted.push({ source, copy, reason });
        continue;
      }
      const node = access.node(source),
        properties = Object.fromEntries(
          Object.keys(node.element.properties)
            .sort()
            .map((field) => {
              const values: UmlModelAtom[] = [];
              for (const atom of node.element.properties[field]!) {
                access.spend();
                if (!atom || typeof atom !== 'object' || !('ref' in atom)) {
                  values.push(atom);
                  continue;
                }
                const target = access.resolve(atom, source.resource),
                  targetKey = key(target);
                let rewritten = f.copies.get(targetKey) ?? target;
                const general = f.generals.get(id);
                if (general && field === 'general')
                  rewritten = general.copies.get(key(general.template))!;
                if (id === key(f.template) && field === 'method') {
                  const method = f.methods.get(targetKey);
                  if (method) rewritten = method.copies.get(targetKey)!;
                }
                if (
                  f.projection.signature &&
                  id === key(f.projection.signature) &&
                  ['extendedSignature', 'redefinedElement', 'parameter', 'inheritedParameter'].includes(
                    field,
                  )
                )
                  rewritten = allCopies.get(targetKey) ?? rewritten;
                // UML 2.5.1 §7.3.3.4 step 3 applies substitutions only inside the copied root.
                if (id !== key(f.template)) rewritten = substitutions.get(targetKey) ?? rewritten;
                if (!eliminated.has(key(rewritten)))
                  values.push({ resource: rewritten.resource, ref: rewritten.ref });
              }
              return [field, values];
            }),
        );
      if (id === key(f.template) && f.methodFor)
        properties.specification = [f.methodFor.copies.get(key(f.methodFor.template))!];
      if (id === key(f.template) && f.methods.size)
        properties.method = [...f.methods.values()].map((m) => m.copies.get(key(m.template))!);
      elements.push({ id: copy.ref, metaclass: node.element.metaclass, properties });
      retained.push({ source, copy });
    }
    return {
      template: f.template,
      root: f.copies.get(key(f.template))!,
      complete: f.projection.parameters.every((p) => p.origin !== 'unbound'),
      formalOrder: f.projection.formalOrder,
      resource: { uri: f.uri, elements },
      copies: retained,
      removed: deleted,
      actuals: f.projection.parameters,
    };
  };
  const related = queue
      .filter((f) => f !== root)
      .sort((a, b) =>
        key(a.template) < key(b.template) ? -1 : key(a.template) > key(b.template) ? 1 : 0,
      ),
    generals = related.filter((f) => !f.methodFor).map(fragment),
    methods = related
      .filter((f) => f.methodFor)
      .map((f) => ({
        ...fragment(f),
        operation: f.methodFor!.copies.get(key(f.methodFor!.template))!,
        parameterCorrespondence: f.correspondence!,
      }));
  return immutableData({
    ...fragment(root),
    format: 'inkstick.uml-template-transfer',
    version: 1,
    umlVersion: document.umlVersion,
    status: 'constructed-transfer',
    appliedSteps: related.length ? [1, 2, 3, 4] : [1, 3, 4],
    binding: binding.binding,
    boundElement: bound,
    ...(generals.length ? { equivalentGenerals: generals } : {}),
    ...(methods.length ? { equivalentMethods: methods } : {}),
    canonicalModel: false,
    fullTemplateExpansionSemantics: false,
    fullModelValidation: false,
    explicitRealizationPublication: 'required-unimplemented',
  });
}

/** Passive explicit query requests;the source model and defaults remain unchanged. */
export function parseNativeTemplateTransferRequests(input: unknown): readonly UmlModelReference[] {
  const parsed = semanticReferenceSchema.array().safeParse(readSemanticJson(input));
  if (!parsed.success)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'invalid-template-transfer-requests',
        path: '/options/templateTransfers',
        message: 'Template transfer requests must be an array of native element references.',
        hint: 'Supply [{resource:"urn:example:model",ref:"binding"}];these are binding identities,not template names.',
      },
    ]);
  if (parsed.data.length > 64)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'inconclusive',
        code: 'template-transfer-request-limit',
        path: '/options/templateTransfers',
        message: 'At most64explicit transfer requests are evaluated per inspection.',
        hint: 'Split this analysis into bounded requests;no transfer graph was published.',
      },
    ]);
  return immutableData(parsed.data);
}

/** Explicit bound-Classifier requests share passive transport and a finite request cap. */
export function parseNativeClassifierCompositionRequests(input: unknown): readonly UmlModelReference[] {
  try {
    return parseNativeTemplateTransferRequests(input);
  } catch (e) {
    if (!(e instanceof SemanticDataError)) throw e;
    throw new SemanticDataError(
      e.diagnostics.map((d) => ({
        ...d,
        code: d.code.replace('template-transfer', 'classifier-composition'),
        path: '/options/classifierCompositions',
        message: d.message
          .replace('Template transfer', 'Classifier composition')
          .replace('transfer requests', 'composition requests'),
        hint: 'Supply at most64native bound-Classifier references;no coordinates or executable data.',
      })),
    );
  }
}
