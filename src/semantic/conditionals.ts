import { NativeActionRuleContext, type ActionRuleReport } from './action-rule-context.js';
import { nativeConditionalRule, nativeConditionalRuleIds } from './conditional-rules.js';
import { immutableData } from './immutable.js';
import type { NativeReferenceRelations } from './relations.js';
import type { UmlModelDocument } from './resources.js';
export interface NativeConditionalReport extends ActionRuleReport {
  readonly fullConditionalNodeValidation: false;
  readonly fullClauseValidation: false;
}
export class NativeConditionalIndex {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly maxSteps: number;
  #context: NativeActionRuleContext;
  #report?: NativeConditionalReport;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: { readonly maxSteps?: number; readonly maxReferenceFacts?: number } = {},
  ) {
    this.#context = new NativeActionRuleContext(input, 'conditional', options);
    this.document = this.#context.document;
    this.relations = this.#context.relations;
    this.maxSteps = this.#context.maxSteps;
    Object.freeze(this);
  }
  inspect(): NativeConditionalReport {
    return (this.#report ??= immutableData({
      ...this.#context.inspect(
        nativeConditionalRuleIds.map((id) => this.#context.catalog.definition(id)),
        (id, rule, g) => nativeConditionalRule(id, rule.id, g),
      ),
      fullConditionalNodeValidation: false,
      fullClauseValidation: false,
    }));
  }
}
