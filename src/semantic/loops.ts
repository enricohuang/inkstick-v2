import { NativeActionRuleContext, type ActionRuleReport } from './action-rule-context.js';
import { nativeLoopRule, nativeLoopRuleNames } from './loop-rules.js';
import { immutableData } from './immutable.js';
import type { NativeReferenceRelations } from './relations.js';
import type { UmlModelDocument } from './resources.js';
export interface NativeLoopReport extends ActionRuleReport {
  readonly fullLoopNodeValidation: false;
}
export class NativeLoopIndex {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly maxSteps: number;
  #context: NativeActionRuleContext;
  #report?: NativeLoopReport;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: { readonly maxSteps?: number; readonly maxReferenceFacts?: number } = {},
  ) {
    this.#context = new NativeActionRuleContext(input, 'loop', options);
    this.document = this.#context.document;
    this.relations = this.#context.relations;
    this.maxSteps = this.#context.maxSteps;
    Object.freeze(this);
  }
  inspect(): NativeLoopReport {
    return (this.#report ??= immutableData({
      ...this.#context.inspect(
        nativeLoopRuleNames.map((name) => this.#context.catalog.definition('LoopNode-' + name)),
        (id, rule, g) => nativeLoopRule(id, rule.facts!.name!, g),
      ),
      fullLoopNodeValidation: false,
    }));
  }
}
