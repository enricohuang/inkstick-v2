import { activityShapes, activityStereotypeShapes } from './activity-shapes.js';

const guide = 'docs/workflow-source-controls.md';
const controls = `${guide}#branches-and-loops`;
const actions = `${guide}#actions-and-notes`;
const containers = `${guide}#containers-and-swimlanes`;

/** UML 2.5.1 §15 describes Activity nodes and flows. PlantUML Activity
 * “Conditional”, “Repeat loop” and “Swimlanes” supply the compact syntax.
 * Stencils apply to measured drawings. Keep typed action kinds and
 * source control ownership in their canonical fields.
 * https://www.omg.org/spec/UML/2.5.1
 * https://plantuml.com/activity-diagram-beta */
export const workflowCapabilities = {
  activityNoteHeads: {
    source: 'Supported Activity notes use the ordinary, floating and styled note forms.',
    canonical: 'A note preserves its attachment owner and outline shape.',
    paint: 'A local note selector changes paint for its own measured note body.',
    reference: actions, evidence: 'examples/source-colored-workflow-notes.ink',
  },
  activityCommandCase: {
    source: 'Recognized Activity control words accept the supported case variants.',
    identity: 'Action captions, predicates, labels and named anchors retain source spelling.',
    canonical: 'Keyword case does not change the canonical node roles or control order.',
    reference: controls, evidence: 'examples/source-workflow-conditional-chains.ink',
  },
  activityControlBodies: {
    source: ['physical multiline if/elseif/else/repeat while captions', 'one-character non-whitespace Unicode circle markers'],
    captions: 'Use supported physical continuation rows for predicate and branch captions.',
    ownership: 'A body shares the branch, loop or scope introduced by its opening command.',
    diagnostics: 'Missing closing delimiter or misplaced control word reports its original position.',
    reference: controls, evidence: 'examples/source-workflow-conditional-chains.ink',
  },
  activityContainers: {
    source: 'Open a group, partition or supported outline around a set of Activity actions.',
    canonical: 'Scope ownership remains on the canonical nodes as they enter or leave the arranged view.',
    closures: 'Matched braces close a scope. Recognized shorthand can lower with a source notice.',
    captions: 'Each scope keeps its own optional heading.',
    notices: 'Migration notices are ordered document presentation with physical source positions.',
    gaps: ['Additional native container and reader combinations'], reference: containers,
  },
  activityConditionals: {
    values: ['horizontal', 'vertical'], canonical: 'layoutOptions.conditionalLayout arranges the admitted decision chain.',
    source: 'Use the supported conditional style and if/elseif/else source.',
    layout: 'The layout preserves predicate ownership, measured guard text and distinct branch ends.',
    reference: 'docs/workflow-conditional-chains.md',
  },
  activityInlineCaptions: {
    source: ['if (Ready?) then (yes) else (no)', 'elseif (Ready?) is (yes) then else (no)'],
    semantics: 'Associate caption text with the written branch and the existing decision scope.', reference: controls,
  },
  activityLists: {
    markers: ['-', '*'], semantics: 'Supported single-line dash and star actions retain authored captions and source order.',
    reference: 'docs/workflow-actions.md#dash-and-star-action-lists',
  },
  activityBranchLabels: {
    field: 'guardDisplay', values: ['brackets', 'plain', 'hidden'],
    semantics: 'Choose the guard’s display treatment while retaining its original condition.', reference: controls,
  },
  activitySymbols: {
    iconPresentation: {
      value: 'icon', source: ':Caption; <<icon>> or - Caption <<icon>>',
      selection: 'An icon suffix can select a compact visual action.', reference: 'docs/workflow-actions.md#compact-action-suffixes',
    },
    stencilField: 'activityShape', stencils: activityShapes, stereotypeStencils: activityStereotypeShapes,
    semanticActionField: 'actionType', actionTypes: ['send-signal', 'accept-event', 'accept-time-event'],
    objectNodeKind: 'object-node', signalObjectField: 'objectNodeNotation',
    semantics: 'Visual stencils, typed action roles and object node identities retain separate fields.',
    reference: 'docs/workflow-actions.md#workflow-stencils',
  },
  activityRepeatCaptions: {
    semantics: 'Repeat and while captions belong to their own measured outgoing edges.',
    fields: ['outgoingLabel', 'outgoingLabelStyle'], reference: 'docs/workflow-loops.md',
    styleReference: 'docs/edge-style-contract.md',
  },
  activityAnchors: {
    syntax: ['label NAME', 'goto NAME'], names: 'Named workflow anchors and jumps use exact written identities.',
    canonical: ['flowAnchors', 'flowJumps'], semantics: 'The presentation link retains its route independently of explicit typed flow edges.',
    gaps: ['Other native jump and label placements'], reference: 'docs/workflow-anchors.md',
  },
  activityAnnotations: {
    semantics: 'An Activity note annotates the selected action, flow or scope with a measured tether.',
    termination: 'A note leaves the surrounding control flow and its termination behavior intact.',
    gaps: ['All native crossings and enclosing scope combinations'], reference: actions,
  },
  conditionViews: {
    canonical: 'Condition and merge presentation fields select a drawing contour independently of semantic ownership.',
    source: 'Use supported ConditionStyle and ConditionEndStyle values.',
    rendering: 'Measure predicate text, branch captions and connector clearance with the selected renderer.',
    gaps: ['Complete native conditional contour and pixel equivalence'], reference: 'docs/workflow-condition-views.md',
  },
  swimlaneFrames: {
    field: 'layoutOptions.swimlaneFrames', values: ['always', 'multiple'],
    source: 'A source swimlane uses the ordinary pipe-delimited heading.',
    semantics: 'Select whether a single lane retains its frame. Lane and action ownership remain available.', reference: containers,
  },
  swimlaneSizing: {
    field: 'layoutOptions.swimlaneWidth', values: ['same', 'nonnegative number'],
    source: 'Use supported swimlane width settings to share measured width or reserve a minimum.',
    semantics: 'The lane layout uses measured headings and content to determine the displayed width.', reference: containers,
  },
} as const;
