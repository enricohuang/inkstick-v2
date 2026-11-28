import type { NativeProfileDisplay } from './profile-captions.js';
import type { TimingDiagram } from '../model.js';
import { SemanticDataError, type SemanticDiagnosticCategory } from './resources.js';
import type { UmlModelWorkspace, UmlBindingProjection } from './workspace.js';
import type { UmlModelIdentity } from './ownership.js';
import {
  NativeInteractionContext,
  interactionKey as key,
  type NativeInteractionOptions,
  type NativeInteractionTrustedContext,
} from './native-interaction-context.js';
import { NativeTimingViewIndex } from './native-timing.js';
import {
  parseExactTimingNumber,
  subtractExactTimingNumbers,
  compareNativeTimingLiterals,
  type ExactTimingNumber,
} from './native-timing-literals.js';
import type { UmlTimingViewData } from './timing-view-data.js';
export interface NativeTimingViewOptions extends NativeInteractionOptions {
  readonly profileDisplay?: NativeProfileDisplay;
  readonly theme?: TimingDiagram['theme'];
  readonly seed?: number;
}
export interface NativeTimingLifelineBinding {
  readonly element: UmlModelIdentity;
  readonly occurrenceId: string;
  readonly presentationId: string;
  readonly label: string;
}
export const timingIdentityKey = key;
/** Validates exact view intent and shares the native Interaction work counter. */
export class TimingViewContext {
  readonly native: NativeInteractionContext;
  readonly bound: NativeInteractionContext['bound'];
  readonly view: ReturnType<NativeInteractionContext['bound']['view']>;
  readonly viewPath: string;
  readonly data: UmlTimingViewData;
  readonly inspection: NativeTimingViewIndex['description'];
  readonly occurrences: readonly UmlBindingProjection[];
  readonly visible = new Map<string, UmlBindingProjection[]>();
  readonly hidden = new Set<string>();
  readonly used = new Set<string>();
  readonly rootOccurrence: UmlBindingProjection;
  readonly lifelines: readonly NativeTimingLifelineBinding[];
  readonly window: { readonly from: ExactTimingNumber; readonly to: ExactTimingNumber };
  readonly duration: number;
  constructor(
    workspace: UmlModelWorkspace,
    readonly viewId: string,
    readonly options: NativeTimingViewOptions,
    trusted?: NativeInteractionTrustedContext,
  ) {
    this.native = new NativeInteractionContext(workspace, options, trusted);
    this.bound = this.native.bound;
    this.view = this.bound.view(viewId);
    this.viewPath = '/views/' + this.bound.document.views.findIndex((v) => v.id === viewId);
    if (this.view.kind !== 'timing')
      this.fail(
        '/kind',
        'native-timing-view-kind',
        'Select an explicit kind:timing view.',
        'unsupported-capability',
      );
    if (!this.view.timingView)
      this.fail(
        '',
        'native-timing-intent-required',
        'Numeric Timing needs explicit samples,window and display unit.',
        'inconclusive',
      );
    this.data = this.view.timingView!;
    if (this.data.version !== 1)
      this.fail(
        '/timingView/version',
        'native-timing-view-version',
        'Only timingView version1 is implemented.',
        'unsupported-capability',
      );
    if (this.view.interactionView)
      this.fail(
        '/interactionView',
        'native-timing-sequence-carrier',
        'The selected Timing adapter requires its own explicit timingView intent.',
        'unsupported-capability',
      );
    const temporal = new Map<string, UmlModelIdentity>();
    const candidates = [
      ...this.data.samples.map((s) => s.element),
      ...(this.data.constraints ?? []).map((b) => b.element),
      ...(this.data.observations ?? []).map((b) => b.element),
    ];
    for (const id of candidates) {
      this.spend();
      const n = this.node(id);
      if (
        [
          'TimeObservation',
          'DurationObservation',
          'TimeExpression',
          'Duration',
          'TimeConstraint',
          'DurationConstraint',
        ].includes(n.metaclass)
      )
        temporal.set(key(id), id);
    }
    if (temporal.size > 256)
      this.fail(
        '/timingView',
        'native-timing-selection-limit',
        'The combined temporal selection exceeds256elements.',
        'inconclusive',
      );
    this.inspection = new NativeTimingViewIndex(
      this.bound.document,
      { ...options, temporalElements: [...temporal.values()] },
      { bound: this.bound, work: this.native.work },
    ).description;
    this.occurrences = this.bound.projectBindings(viewId);
    for (const o of this.occurrences) {
      this.spend();
      const k = key(o.element);
      if (o.effectiveHidden) this.hidden.add(k);
      else {
        const a = this.visible.get(k) ?? [];
        a.push(o);
        this.visible.set(k, a);
      }
    }
    for (const k of this.visible.keys()) this.hidden.delete(k);
    this.rootOccurrence = this.pick(options.interaction)!;
    if (this.rootOccurrence.parent !== undefined)
      this.fail(
        '/occurrences',
        'native-timing-root-parent',
        'The Interaction occurrence must be a visual root.',
      );
    this.used.add(key(options.interaction));
    let lives = this.inspection.basis.lifelines.filter((l) => this.visible.has(key(l.element)));
    if (!lives.length || lives.length > 64)
      this.fail(
        '/occurrences',
        'native-timing-lifelines',
        'Select1to64visible native Lifelines.',
        'inconclusive',
      );
    if (this.data.lifelineOrder) {
      const order = this.data.lifelineOrder,
        ids = new Set(order.map(key));
      this.spend(order.length);
      if (
        ids.size !== lives.length ||
        order.length !== lives.length ||
        lives.some((l) => !ids.has(key(l.element)))
      )
        this.fail(
          '/timingView/lifelineOrder',
          'native-timing-lifeline-order',
          'Lifeline order must be a full permutation of the visible native Lifelines.',
        );
      const rows = new Map(lives.map((l) => [key(l.element), l]));
      lives = order.map((id) => rows.get(key(id))!);
    } else
      lives = [...lives].sort((a, b) => {
        this.spend();
        return key(a.element) < key(b.element) ? -1 : key(a.element) > key(b.element) ? 1 : 0;
      });
    this.lifelines = lives.map((l) => {
      const o = this.pick(l.element)!;
      this.parent(o);
      this.used.add(key(l.element));
      return {
        element: l.element,
        occurrenceId: o.id,
        presentationId: this.id(o.id),
        label: this.text(
          l.name +
            (l.selector ? '[' + l.selector.caption + ']' : '') +
            (l.representedType ? ' : ' + this.name(l.representedType) : ''),
        ),
      };
    });
    this.window = {
      from: this.number(this.data.window.from, '/timingView/window/from'),
      to: this.number(this.data.window.to, '/timingView/window/to'),
    };
    if (this.compare(this.window.from, this.window.to) > 0)
      this.fail(
        '/timingView/window',
        'native-timing-window',
        'The exact Timing window is reversed.',
      );
    // Preserve both authored endpoints, then subtract them exactly.
    // Converting both large endpoints first would erase a short window.
    const span = this.difference(this.window.to, this.window.from);
    this.duration = Number(span.text);
    if (
      !Number.isFinite(this.duration) ||
      (span.coefficient !== '0' &&
        (this.duration === 0 || !Number.isFinite(20000 / this.duration)))
    )
      this.fail(
        '/timingView/window',
        'native-timing-plot-range',
        'The exact window has no finite usable numeric plotting span.',
        'inconclusive',
      );
  }
  fail(
    suffix: string,
    code: string,
    message: string,
    category: SemanticDiagnosticCategory = 'invalid-model',
    id = this.options.interaction,
  ): never {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        path: suffix.startsWith('/options') ? suffix : this.viewPath + suffix,
        resourceUri: id.resource,
        elementId: id.ref,
        message,
        hint:
          category === 'inconclusive'
            ? 'Keep symbolic data for inspection or provide finite explicit sample/bound intent within the shared work allowance.'
            : 'Repair qualified native roles,visible occurrences or explicit timingView bindings;display positions and units never create native facts.',
      },
    ]);
  }
  spend(amount = 1) {
    if ((this.native.work.used += amount) > this.native.work.limit)
      this.fail(
        '/timingView',
        'native-timing-view-budget',
        'The shared native Timing projection allowance was exhausted.',
        'inconclusive',
      );
  }
  node(id: UmlModelIdentity) {
    return this.native.node(id);
  }
  name(id: UmlModelIdentity) {
    return this.native.name(id);
  }
  text(value: string) {
    this.spend(value.length + 1);
    if (value.length > 8000)
      this.fail(
        '/timingView',
        'native-timing-view-caption-limit',
        'A passive Timing caption exceeds8000characters.',
        'inconclusive',
      );
    return value;
  }
  id(value: string) {
    this.spend(value.length + 1);
    return (
      'timing_' +
      Array.from({ length: value.length }, (_, i) =>
        value.charCodeAt(i).toString(16).padStart(4, '0'),
      ).join('')
    );
  }
  number(text: string, path: string) {
    return parseExactTimingNumber(text, {
      spend: (n) => this.spend(n),
      limit: (m) => this.fail(path, 'native-timing-view-number-limit', m, 'inconclusive'),
      negative: () =>
        this.fail(
          path,
          'native-timing-negative-sample',
          'Negative positions are outside the finite nonnegative Timing adapter.',
          'unsupported-capability',
        ),
    });
  }
  compare(a: ExactTimingNumber, b: ExactTimingNumber) {
    return compareNativeTimingLiterals(a, b, (n) => this.spend(n));
  }
  difference(a: ExactTimingNumber, b: ExactTimingNumber) {
    return subtractExactTimingNumbers(a, b, (n) => this.spend(n));
  }
  position(at: ExactTimingNumber, path: string) {
    if (this.compare(at, this.window.from) < 0 || this.compare(at, this.window.to) > 0)
      this.fail(
        path,
        'native-timing-sample-window',
        'The exact sample is outside the authored view window.',
      );
    const relative = this.difference(at, this.window.from);
    const value = Number(relative.text);
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      value > this.duration ||
      (relative.coefficient !== '0' && value === 0)
    )
      this.fail(
        path,
        'native-timing-plot-range',
        'This exact position has no usable finite relative plotting coordinate.',
        'inconclusive',
      );
    return value;
  }
  pick(id: UmlModelIdentity, required = true) {
    const a = this.visible.get(key(id)) ?? [];
    this.spend();
    if (a.length > 1 || (required && a.length !== 1))
      this.fail(
        '/occurrences',
        'native-timing-occurrence',
        'A selected glyph requires one unique visible occurrence.',
        'invalid-model',
        id,
      );
    return a[0];
  }
  parent(o: UmlBindingProjection) {
    if (o.parent !== undefined && o.parent !== this.rootOccurrence.id)
      this.fail(
        '/occurrences',
        'native-timing-parent',
        'Timing glyph occurrences must be visual roots or children of the selected Interaction frame.',
        'invalid-model',
        o.element,
      );
  }
  use(id: UmlModelIdentity, required = false) {
    if (this.hidden.has(key(id)))
      this.fail(
        '/occurrences',
        'native-timing-hidden-element',
        'A bound element or actual event is explicitly hidden.',
        'invalid-model',
        id,
      );
    const o = this.pick(id, required);
    if (o) this.parent(o);
    this.used.add(key(id));
    return o;
  }
  life(id: UmlModelIdentity) {
    const l = this.lifelines.find((l) => key(l.element) === key(id));
    this.spend();
    if (!l)
      this.fail(
        '/occurrences',
        'native-timing-lifeline-endpoint',
        'A bound event needs its actual covered visible Lifeline.',
        'invalid-model',
        id,
      );
    return l!;
  }
  finish() {
    for (const o of this.occurrences)
      if (!o.effectiveHidden && !this.used.has(key(o.element)))
        this.fail(
          '/occurrences',
          'native-timing-unbound-glyph',
          'A visible occurrence has no implemented explicit Timing binding.',
          'invalid-model',
          o.element,
        );
  }
}
