import { z } from 'zod';
import { getUmlMetamodelCatalog } from './catalog.js';
import { NativeClassifierIndex } from './classifiers.js';
import { formatLiteralCaption, literalCaptionQueries } from './literal-notation.js';
import { NativeValueSpecificationIndex, type NativeValueQueryValue } from './value-specifications.js';
import { templateTransferFragments } from './template-transfer.js';
import type { NativeTemplateBinding } from './templates.js';
import type { NativeClassifierComposition } from './template-composition.js';
import { SemanticDataError, SemanticReferenceIndex, type UmlModelDocument } from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type { SemanticWorkspaceBindings } from './workspace.js';

export const nativeTemplateViewOptionsSchema = z.strictObject({
  showTemplates: z
    .boolean()
    .optional()
    .describe(
      'Opt-in native251 Class/DataType/Interface template headers,typed literal defaults,bindings and effective member Type captions;default false.',
    )
    .meta({ default: false }),
  maxTemplateViewSteps: z
    .number()
    .int()
    .min(1)
    .max(Number.MAX_SAFE_INTEGER)
    .optional()
    .describe(
      'Shared selected template-view fact/descriptor/member/text work;default100000. Core template query limits also apply.',
    )
    .meta({ default: 100000 }),
});
export function parseNativeTemplateViewOptions(input: unknown) {
  const fields = input as Record<string, unknown>,
    parsed = nativeTemplateViewOptionsSchema.safeParse({
      showTemplates: fields?.showTemplates,
      maxTemplateViewSteps: fields?.maxTemplateViewSteps,
    });
  if (!input || typeof input !== 'object' || Array.isArray(input) || !parsed.success)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-template-view-options',
        path: '/options',
        message:
          'Template display needs showTemplates:boolean and a positive safe-integer maxTemplateViewSteps.',
        hint: 'Use showTemplates(default false) and maxTemplateViewSteps(default100000).',
      },
    ]);
  return {
    showTemplates: parsed.data.showTemplates === true,
    maxTemplateViewSteps: parsed.data.maxTemplateViewSteps ?? 100000,
  };
}
export interface NativeTemplateFormalView {
  readonly formal: UmlModelIdentity;
  readonly parameteredElement: UmlModelIdentity;
  readonly parameteredKind: string;
  readonly constrainingClassifiers: readonly UmlModelIdentity[];
  readonly default?: UmlModelIdentity;
  readonly parameteredType?: UmlModelIdentity;
  readonly defaultLiteral?: {
    readonly type: UmlModelIdentity;
    readonly value: NativeValueQueryValue;
    readonly scalarStored: boolean;
    readonly text: string;
  };
  readonly caption: string;
}
export interface NativeTemplateViewBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly classifier: UmlModelIdentity;
  readonly signature?: UmlModelIdentity;
  readonly formals: readonly NativeTemplateFormalView[];
  readonly bindings: readonly NativeTemplateBinding[];
  readonly remainingFormals: readonly UmlModelIdentity[];
  readonly keywordIsProfileApplication: false;
  readonly canonicalModelChanged: false;
}
export interface NativeTemplateMemberSelection {
  readonly member: UmlModelIdentity;
  readonly copy?: UmlModelIdentity;
  readonly binding?: UmlModelIdentity;
  readonly template?: UmlModelIdentity;
}
export interface NativeTemplateMemberViewBinding extends NativeTemplateMemberSelection {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly memberKey: string;
  readonly classifier: UmlModelIdentity;
  readonly types: readonly {
    readonly element: UmlModelIdentity;
    readonly declared?: UmlModelIdentity;
    readonly effective?: UmlModelIdentity;
  }[];
}
interface Origin {
  source: UmlModelIdentity;
  binding: UmlModelIdentity;
  template: UmlModelIdentity;
}
interface Context {
  signature?: UmlModelIdentity;
  formals: readonly NativeTemplateFormalView[];
  bindings: readonly NativeTemplateBinding[];
  composition?: NativeClassifierComposition;
  references?: SemanticReferenceIndex;
  features?: readonly UmlModelIdentity[];
  origins: Map<string, Origin>;
  copies: Map<string, UmlModelIdentity>;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
const compare = (a: UmlModelIdentity, b: UmlModelIdentity) =>
  key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;

/**
 * UML 2.5.1 §§7.3.4 and 9.3.4 define the signature and binding captions.
 * Project a read-only view of the transfers. Stable row keys still select the
 * original Feature and Parameter, even when its caption shows an effective Type.
 */
export class NativeTemplateViews {
  readonly bindings: NativeTemplateViewBinding[] = [];
  readonly members: NativeTemplateMemberViewBinding[] = [];
  #references: SemanticReferenceIndex;
  #catalog = getUmlMetamodelCatalog('2.5.1');
  #contexts = new Map<string, Context>();
  #paths = new Map<string, string>();
  #values?: NativeValueSpecificationIndex;
  #steps = 0;
  constructor(
    readonly bound: SemanticWorkspaceBindings,
    readonly maxSteps: number,
    readonly interfaceSource?: (id: UmlModelIdentity) => void,
  ) {
    this.#references = new SemanticReferenceIndex(bound.document.model);
    for (const [ri, r] of bound.document.model.resources.entries())
      for (const [ei, e] of r.elements.entries())
        this.#paths.set(key({ resource: r.uri, ref: e.id }), `/model/resources/${ri}/elements/${ei}`);
  }
  spend(amount = 1): void {
    this.#steps += amount;
    if (this.#steps > this.maxSteps)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'native-template-view-budget',
          path: '/options/maxTemplateViewSteps',
          message: `Template view exhausted its shared ${this.maxSteps}-step work budget.`,
          hint: 'Increase maxTemplateViewSteps or select fewer/shorter template headers and effective rows;no partial bundle is returned.',
        },
      ]);
  }
  #fail(id: UmlModelIdentity, field: string, code: string, message: string, inconclusive = false): never {
    throw new SemanticDataError([
      {
        severity: 'error',
        category: inconclusive ? 'inconclusive' : 'unsupported-capability',
        code,
        path: (this.#paths.get(key(id)) ?? '/model') + '/properties/' + field,
        resourceUri: id.resource,
        elementId: id.ref,
        message,
        hint: 'Use ordered Class, DataType or Interface templates with Classifier or explicitly typed scalar value formals and supported effective descriptors.',
      },
    ]);
  }
  #node(id: UmlModelIdentity) {
    const result = this.#references.resolve(id);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return result.element;
  }
  #refs(id: UmlModelIdentity, field: string) {
    this.spend();
    const result = this.bound.relations().referenceSet(id, field);
    this.spend(result.length);
    return result;
  }
  #name(id: UmlModelIdentity) {
    return String(this.#node(id).properties.name?.[0] ?? id.ref);
  }
  #literal(id: UmlModelIdentity): NonNullable<NativeTemplateFormalView['defaultLiteral']> {
    const node = this.#node(id);
    const query = literalCaptionQueries[node.metaclass];
    if (!query)
      this.#fail(
        id,
        'value',
        'native-template-default-unsupported',
        `Template value ${node.metaclass} is outside the selected scalar literal notation.`,
      );
    // The literal query yields a denotation, including any omitted scalar's
    // default. The formal and actual still need their own explicit UML Type.
    const type = this.#refs(id, 'type')[0];
    if (!type)
      this.#fail(
        id,
        'type',
        'native-template-value-type-inconclusive',
        'The selected template value needs an explicit qualified native Type.',
        true,
      );
    this.#values ??= new NativeValueSpecificationIndex(this.bound.relations(), {
      maxSteps: this.maxSteps,
      maxStringLength: 8000,
      consumeWork: () => this.spend(),
    });
    const result = this.#values.query(id, query);
    const value = node.metaclass === 'LiteralNull' ? ({ kind: 'null' } as const) : result.value;
    if (value.kind === 'null' && node.metaclass !== 'LiteralNull')
      this.#fail(
        id,
        'value',
        'native-template-literal-inconclusive',
        'The selected non-null template literal has no scalar denotation.',
        true,
      );
    return {
      type,
      value,
      scalarStored: Object.hasOwn(node.properties, 'value'),
      text: this.text(id, formatLiteralCaption(value)),
    };
  }
  text(id: UmlModelIdentity, text: string): string {
    this.spend(text.length + 1);
    if (text.length > 8000)
      this.#fail(
        id,
        'name',
        'native-template-view-character-limit',
        'A composed template/member caption exceeds8000characters.',
        true,
      );
    return text;
  }
  #facts(model: UmlModelDocument): void {
    for (const r of model.resources)
      for (const e of r.elements)
        this.spend(1 + Object.values(e.properties).reduce((n, a) => n + a.length, 0));
  }
  #formals(signature: UmlModelIdentity): readonly NativeTemplateFormalView[] {
    const members = this.bound.templates().parameterSet(signature),
      element = this.#node(signature),
      wanted = new Set(members.map(key));
    this.spend(members.length);
    const ordered = (element.properties.parameter ?? element.properties.ownedParameter)?.map((a) => {
      const r = a as { resource?: string; ref: string };
      return { resource: r.resource ?? signature.resource, ref: r.ref };
    });
    if (
      members.length > 1 &&
      (!ordered || ordered.length !== members.length || ordered.some((id) => !wanted.has(key(id))))
    )
      this.#fail(
        signature,
        'parameter',
        'native-template-formal-order-inconclusive',
        'Native formal membership has no complete explicit or owned-only order.',
        true,
      );
    return (ordered ?? members).map((formal) => {
      this.spend();
      const f = this.#node(formal),
        fallback = this.#refs(formal, 'default')[0];
      if (fallback && this.#node(fallback).metaclass === 'OpaqueExpression')
        this.#fail(
          formal,
          'default',
          'native-template-default-unsupported',
          'Opaque template defaults remain passive and are unsupported for display.',
        );
      const parameteredElement = this.#refs(formal, 'parameteredElement')[0]!;
      const parameteredKind = this.#node(parameteredElement).metaclass;
      if (f.metaclass === 'TemplateParameter' && literalCaptionQueries[parameteredKind]) {
        const parameteredType = this.#refs(parameteredElement, 'type')[0];
        if (!parameteredType)
          this.#fail(
            parameteredElement,
            'type',
            'native-template-value-type-inconclusive',
            'A scalar value formal needs an explicit qualified native Type.',
            true,
          );
        const defaultLiteral = fallback ? this.#literal(fallback) : undefined;
        return {
          formal,
          parameteredElement,
          parameteredKind,
          parameteredType,
          constrainingClassifiers: [],
          ...(defaultLiteral ? { default: fallback, defaultLiteral } : {}),
          caption: this.text(
            formal,
            this.#name(parameteredElement) +
              ': ' +
              this.#name(parameteredType) +
              (defaultLiteral ? ' = ' + defaultLiteral.text : ''),
          ),
        };
      }
      if (f.metaclass !== 'ClassifierTemplateParameter')
        this.#fail(
          formal,
          'parameteredElement',
          'native-template-parameter-kind-unsupported',
          `Native ${f.metaclass} formal with ${parameteredKind} is outside the selected template notation.`,
        );
      const constrainingClassifiers = [...this.#refs(formal, 'constrainingClassifier')].sort(compare);
      const caption = this.text(
        formal,
        this.#name(parameteredElement) +
          ': ' +
          parameteredKind +
          (constrainingClassifiers.length
            ? ' extends ' + constrainingClassifiers.map((id) => this.#name(id)).join(' & ')
            : '') +
          (fallback ? ' = ' + this.#name(fallback) : ''),
      );
      return {
        formal,
        parameteredElement,
        parameteredKind,
        constrainingClassifiers,
        ...(fallback ? { default: fallback } : {}),
        caption,
      };
    });
  }
  #context(
    owner: UmlModelIdentity,
    signature: UmlModelIdentity | undefined,
    bindingIds: readonly UmlModelIdentity[],
  ): Context {
    const hit = this.#contexts.get(key(owner));
    if (hit) return hit;
    const context: Context = {
      signature,
      formals: signature ? this.#formals(signature) : [],
      bindings: [],
      origins: new Map(),
      copies: new Map(),
    };
    // §9.3.3.1 composes one anonymous intermediate per binding. Keep both
    // directions of the origin mapping since each binding may copy the same Feature.
    const bindings = bindingIds.map((id) => this.bound.templates().binding(id));
    for (const binding of bindings) {
      this.spend(binding.parameters.length + 1);
      this.#formals(binding.signature);
    }
    context.bindings = bindings;
    if (bindings.length) {
      this.#facts(this.bound.document.model);
      const composition = this.bound.templates().classifierComposition(owner);
      context.composition = composition;
      this.#facts(composition.evaluationModel);
      context.references = new SemanticReferenceIndex(composition.evaluationModel);
      for (const intermediate of composition.intermediates)
        for (const fragment of templateTransferFragments(intermediate.transfer)) {
          if (this.#node(fragment.template).metaclass === 'Interface')
            this.interfaceSource?.(fragment.template);
          for (const entry of fragment.copies) {
            this.spend();
            context.origins.set(key(entry.copy), {
              source: entry.source,
              binding: intermediate.binding,
              template: fragment.template,
            });
            context.copies.set(
              JSON.stringify([key(intermediate.binding), key(entry.source)]),
              entry.copy,
            );
          }
        }
      const classifiers = new NativeClassifierIndex(composition.evaluationModel, {
        initializeWork: () => this.spend(),
      });
      context.features = classifiers.allFeatures(owner, undefined, () => this.spend());
    }
    this.#contexts.set(key(owner), context);
    return context;
  }
  header(
    owner: UmlModelIdentity,
    presentationId: string,
    occurrenceId: string,
  ): { templateParameters?: string[]; label?: string } {
    this.spend();
    const signature = this.#refs(owner, 'ownedTemplateSignature')[0],
      bindingIds = this.#refs(owner, 'templateBinding');
    if (!signature && !bindingIds.length) {
      this.#contexts.set(key(owner), {
        formals: [],
        bindings: [],
        origins: new Map(),
        copies: new Map(),
      });
      return {};
    }
    if (!['Class', 'DataType', 'Interface'].includes(this.#node(owner).metaclass))
      this.#fail(
        owner,
        'ownedTemplateSignature',
        'native-template-classifier-kind-unsupported',
        'This template header subset requires exact Class,DataType or Interface.',
      );
    const context = this.#context(owner, signature, bindingIds),
      remaining = new Map<string, NativeTemplateFormalView>(),
      captions: string[] = [];
    for (const binding of context.bindings) {
      const formals = this.#formals(binding.signature),
        byId = new Map(formals.map((f) => [key(f.formal), f]));
      const entries = formals.map((f) =>
        binding.parameters.find((p) => key(p.formal) === key(f.formal))!,
      );
      for (const entry of entries)
        if (entry.origin === 'unbound') remaining.set(key(entry.formal), byId.get(key(entry.formal))!);
      const template = this.#refs(
        binding.signature,
        this.#node(binding.signature).metaclass === 'RedefinableTemplateSignature'
          ? 'classifier'
          : 'template',
      )[0]!;
      captions.push(
        '«bind» ' +
          this.#name(template) +
          '<' +
          entries
            .map((p) => {
              const name = this.#name(p.parameteredElement) + ' → ';
              if (!p.actual) return name + 'unbound';
              const isValue = byId.get(key(p.formal))?.parameteredType !== undefined;
              return name + (isValue ? this.#literal(p.actual).text : this.#name(p.actual));
            })
            .join(', ') +
          '>',
      );
    }
    const parameters = [...context.formals, ...remaining.values()],
      templateParameters = parameters.map((p) => p.caption);
    const label = captions.length
      ? this.text(owner, [this.#name(owner), ...captions].join('\n'))
      : undefined;
    this.bindings.push({
      presentationId,
      occurrenceId,
      classifier: owner,
      ...(signature ? { signature } : {}),
      formals: context.formals,
      bindings: context.bindings,
      remainingFormals: [...remaining.values()].map((f) => f.formal),
      keywordIsProfileApplication: false,
      canonicalModelChanged: false,
    });
    return {
      ...(templateParameters.length ? { templateParameters } : {}),
      ...(label === undefined ? {} : { label }),
    };
  }
  rows(
    owner: UmlModelIdentity,
    field: 'ownedAttribute' | 'ownedOperation',
    base: readonly UmlModelIdentity[],
    inherited: boolean,
  ): readonly NativeTemplateMemberSelection[] {
    const context = this.#contexts.get(key(owner));
    if (!context?.composition) return base.map((member) => ({ member }));
    const kind = field === 'ownedAttribute' ? 'Property' : 'Operation',
      available = new Set(context.features!.map(key)),
      rows: NativeTemplateMemberSelection[] = base
        .filter((id) => available.has(key(id)))
        .map((member) => ({ member })),
      seen = new Set(rows.map((r) => key(r.member)));
    for (const intermediate of context.composition.intermediates) {
      const source = intermediate.transfer.template,
        element = this.#node(source),
        direct = this.bound.relations().referenceSet(source, field),
        stored = element.properties[field];
      if (direct.length > 1 && stored === undefined)
        this.#fail(
          source,
          field,
          'native-template-member-order-inconclusive',
          'Template owned members have no established native sequence.',
          true,
        );
      const ordered =
        stored?.map((a) => {
          const r = a as { resource?: string; ref: string };
          return { resource: r.resource ?? source.resource, ref: r.ref };
        }) ?? direct;
      const sourceFeatures = inherited
        ? this.bound.classifiers().allFeatures(source, undefined, () => this.spend())
        : [];
      const extra = sourceFeatures
        .filter((id) => !ordered.some((own) => key(own) === key(id)))
        .sort(compare);
      for (const original of [...ordered, ...extra]) {
        const copy =
          context.copies.get(JSON.stringify([key(intermediate.binding), key(original)])) ?? original;
        this.spend();
        if (!available.has(key(copy)) || seen.has(key(copy))) continue;
        const found = context.references!.resolve(copy);
        if (!found.ok) throw new SemanticDataError([found.diagnostic]);
        if (!this.#catalog.isSubtypeOf(found.element.metaclass, kind)) continue;
        const origin = context.origins.get(key(copy));
        rows.push({
          member: original,
          ...(origin ? { copy } : {}),
          binding: intermediate.binding,
          template: origin?.template ?? source,
        });
        seen.add(key(copy));
      }
    }
    return rows;
  }
  owned(
    owner: UmlModelIdentity,
    field: 'ownedAttribute' | 'ownedOperation',
  ): readonly UmlModelIdentity[] {
    const members = this.#refs(owner, field),
      stored = this.#node(owner).properties[field];
    if (members.length > 1 && stored === undefined)
      this.#fail(
        owner,
        field,
        'native-template-member-order-inconclusive',
        'Direct members have no established native sequence.',
        true,
      );
    return (
      stored?.map((a) => {
        const r = a as { resource?: string; ref: string };
        return { resource: r.resource ?? owner.resource, ref: r.ref };
      }) ?? members
    );
  }
  type(
    owner: UmlModelIdentity,
    row: NativeTemplateMemberSelection,
    subject = row.member,
  ): UmlModelIdentity | undefined {
    if (!row.binding) return this.bound.relations().referenceSet(subject, 'type')[0];
    const context = this.#contexts.get(key(owner))!,
      copy =
        context.copies.get(JSON.stringify([key(row.binding), key(subject)])) ??
        (!row.copy ? subject : undefined);
    if (!copy)
      this.#fail(
        subject,
        'type',
        'native-template-effective-origin-inconclusive',
        'The existing descriptor has no copy/origin correspondence for this member or Parameter.',
        true,
      );
    const found = context.references!.resolve(copy);
    if (!found.ok) throw new SemanticDataError([found.diagnostic]);
    const atom = found.element.properties.type?.[0] as { resource?: string; ref: string } | undefined;
    if (!atom) return undefined;
    this.spend();
    const resolved = context.references!.resolve(atom, copy.resource);
    if (!resolved.ok) throw new SemanticDataError([resolved.diagnostic]);
    // Captions use public source identities, including when a copied Type
    // is itself a template member represented inside the evaluation model.
    return context.origins.get(key(resolved.target))?.source ?? resolved.target;
  }
  member(
    row: NativeTemplateMemberSelection,
    classifier: UmlModelIdentity,
    presentationId: string,
    occurrenceId: string,
    memberKey: string,
  ): void {
    this.spend();
    if (!row.binding) return;
    const element = this.#node(row.member),
      subjects =
        element.metaclass === 'Operation'
          ? this.bound.relations().referenceSet(row.member, 'ownedParameter')
          : [row.member];
    const types = subjects.map((element) => {
      const declared = this.bound.relations().referenceSet(element, 'type')[0],
        effective = this.type(classifier, row, element);
      return {
        element,
        ...(declared ? { declared } : {}),
        ...(effective ? { effective } : {}),
      };
    });
    this.members.push({ ...row, classifier, presentationId, occurrenceId, memberKey, types });
  }
}
