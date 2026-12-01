import { conditionalChainDiagnostics } from './conditional-chains.js';
import { flowAnchorDiagnostics } from './flow-anchors.js';
import { partiallyOverlap } from './layout-groups.js';
import { stateBoundaryOwners, stateSymbol, stateSymbolDefinitions } from './state-symbols.js';
import { mixedClassifierKinds, mixedStateKinds, mixedViewNotation } from './mixed-views.js';
import { classifierNotationDefinitions } from './classifier-notations.js';
import { nodeQualifiedName, qualifiedNameKey } from './names.js';
import type { SourceLog } from './diagnostics.js';
import { calendarTimeZone } from './calendar.js';
import { transferAuthoring } from './authoring-context.js';
import { richDisplayDiagnostics } from './display-text.js';
import { hasDocumentAnnotations } from './document-annotations.js';
import { genericRealizationEndpoint, interfaceRealizationClient } from './realizations.js';
import { jsonDataDiagnostic } from './json-data.js';
import { rawSubdiagramChildren, subdiagramDiagnosticAt, subdiagramTreeDiagnostic } from './subdiagrams.js';
import { messageLifecycle } from './sequence-messages.js';
import { resolveSequenceNumbering } from './sequence-numbering.js';
import { sequenceControlDiagnostics } from './sequence-controls.js';
import { fragmentLifetimeMode, lifetime, resolveSequenceLifetimes } from './sequence-lifetimes.js';
import { visibleSequenceParticipants } from './sequence-participants.js';
import { DiagramError, type Diagnostic } from './diagnostics.js';
import { DiagramSchema, type Diagram, type DiagramEdge, type GraphDiagram, type SequenceDiagram, type SequenceEvent, type TimingDiagram, type TimingValue } from './model.js';
import { boxedClassifierKinds, containerKinds, isBoundaryPortOwner, umlPortOwners } from './registry.js';
import { externalWorkflowNote, workflowLaneCells } from './workflow-swimlanes.js';
import { validateWorkflowPartitions } from './workflow-partitions.js';
import { memberSelectorOwner, selectedMember } from './members.js';
import { descriptionShapeDefinitions } from './description-shapes.js';
import { analogRange, clockCycleBounds, timingValueStates, timingWindow } from './timing.js';
import { timingDatePattern } from './timing-time.js';
import { parseMultiplicity } from './multiplicity.js';
import { getUmlBackend, isSupportedUmlVersion, supportedUmlVersions, type UmlBackend } from './uml.js';
import { activityDiagnostics } from './activity-policy.js';
import { stateMachineDiagnostics } from './state-machine-policy.js';
import { implementationDiagnostics } from './implementation-policy.js';
import { directFontTarget, fontNames, fontReferences } from './fonts.js';
import { styleFontSlots } from './style-fonts.js';

export interface ValidationResult {
  ok: boolean;
  diagram?: Diagram;
  diagnostics: Diagnostic[];
  logs?: SourceLog[];
}

function styleFontDiagnostics(diagram: Diagram): Diagnostic[] {
  const references = fontReferences(diagram.fonts, diagram.fontAliases);
  const result: Diagnostic[] = [];
  for (const { style, field, path } of styleFontSlots(diagram)) {
    const name = style[field];
    if (name === undefined || name === 'mono' || name === 'diagram' || references.has(name.toLowerCase())) continue;
    result.push({ severity: 'error', code: 'font-unregistered', path,
      message: `Font family "${name}" is not registered.`, hint: 'Supply a captured family or a portable alias for this text style.' });
  }
  return result;
}

const canContainGraphNode = (node: GraphDiagram['nodes'][number]): boolean => containerKinds.has(node.kind) && !node.stateNotation &&
  (!node.descriptionShape || descriptionShapeDefinitions[node.descriptionShape].nestable);

function reservedFontAlias(input: unknown): Diagnostic | undefined {
  if (!input || typeof input !== 'object') return;
  if ('fontAliases' in input && input.fontAliases && typeof input.fontAliases === 'object' &&
      Object.hasOwn(input.fontAliases, '__proto__')) {
    return { severity: 'error', code: 'font-alias-name', path: 'fontAliases.__proto__',
      message: 'This font alias name is reserved by the JSON resource registry.', hint: 'Use a different logical family name.' };
  }
  for (const [id, child] of rawSubdiagramChildren(input)) {
    const issue = reservedFontAlias(child);
    if (issue) return subdiagramDiagnosticAt(id, issue);
  }
}

export function validateModel(input: unknown): ValidationResult {
  const dataIssue = jsonDataDiagnostic(input);
  if (dataIssue) return { ok: false, diagnostics: [dataIssue] };
  const treeIssue = subdiagramTreeDiagnostic(input);
  if (treeIssue) return { ok: false, diagnostics: [treeIssue] };
  // The record parser omits this reserved property. Locate it before
  // schema parsing so a supplied alias cannot disappear from the model.
  const aliasIssue = reservedFontAlias(input);
  if (aliasIssue) return { ok: false, diagnostics: [aliasIssue] };
  if (input && typeof input === 'object' && 'umlVersion' in input &&
      typeof input.umlVersion === 'string' && !isSupportedUmlVersion(input.umlVersion)) {
    return { ok: false, diagnostics: [{
      severity: 'error',
      code: 'unsupported-uml-version',
      path: 'umlVersion',
      message: `UML "${input.umlVersion}" is not implemented in this release.`,
      hint: `Implemented notation subsets: ${supportedUmlVersions.join(', ')}. Keep the declared version; migration requires an explicit, supported adapter.`,
    }] };
  }

  const parsed = DiagramSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, diagnostics: parsed.error.issues.map(issue => ({
      severity: 'error', code: 'schema', path: issue.path.join('.') || '$', message: issue.message,
    })) };
  }

  const diagram = parsed.data;
  transferAuthoring(input, diagram);
  const backend = getUmlBackend(diagram.umlVersion);
  if (!backend.profile.diagramTypes.includes(diagram.type)) return {
    ok: false, diagram,
    diagnostics: [{
      severity: 'error', code: 'uml-version-diagram', path: 'type',
      message: `${diagram.type} diagrams are not implemented for native UML ${diagram.umlVersion}.`,
      hint: 'Use a diagram family available for this edition, or select an explicit supported UML version.',
    }],
  };
  const diagnostics = [...richDisplayDiagnostics(diagram), ...styleFontDiagnostics(diagram)];
  // A child receives no host font or notation context. Prefix its own
  // diagnostics so the caller can address the exact catalog entry.
  for (const [id, child] of Object.entries(diagram.subdiagrams ?? {})) {
    const checked = validateModel(child.diagram);
    if (checked.diagram) child.diagram = checked.diagram;
    diagnostics.push(...checked.diagnostics.map(issue => subdiagramDiagnosticAt(id, issue)));
  }
  if (diagram.fontAliases) {
    const names = fontNames(diagram.fonts);
    for (const [name, target] of Object.entries(diagram.fontAliases)) {
      const path = `fontAliases.${name}`;
      if (names.has(name.toLowerCase())) diagnostics.push({ severity: 'error', code: 'font-alias-collision', path,
        message: `Font alias "${name}" conflicts with a registered family.`, hint: 'Use a distinct alias name.' });
      if (!directFontTarget(target, names)) diagnostics.push({ severity: 'error', code: 'font-alias-target', path,
        message: `Font alias target "${target}" is not registered.`, hint: 'Target diagram, mono or a captured family directly.' });
    }
  }
  if (diagram.type === 'sequence') {
    const result = validateSequence(diagram, backend);
    return diagnostics.length
      ? { ...result, ok: result.ok && !diagnostics.some(row => row.severity === 'error'), diagnostics: [...diagnostics, ...result.diagnostics] }
      : result;
  }
  const add = (code: string, path: string, message: string, hint?: string, severity: Diagnostic['severity'] = 'error') => {
    diagnostics.push({ severity, code, path, message, ...(hint && { hint }) });
  };
  if (diagram.type === 'timing') {
    validateTiming(diagram, add);
    return { ok: !diagnostics.some(row => row.severity === 'error'), diagram, diagnostics };
  }
  diagnostics.push(...stateMachineDiagnostics(diagram, backend.rules.stateMachine));
  diagnostics.push(...activityDiagnostics(diagram, backend.rules.activity));
  if (diagram.diagnosticView && (diagram.type !== 'class' || !diagram.emptyView))
    add('diagnostic-view-content', 'diagnosticView', 'A diagnostic view requires an empty Class presentation.',
      'Use type: class, emptyView: true, nodes: [] and edges: [].');
  if (diagram.emptyView && (diagram.nodes.length || diagram.edges.length || diagram.layoutGroups || diagram.flowAnchors || diagram.flowJumps))
    add('empty-view-content', 'emptyView', 'An empty graph view cannot contain nodes, relationships or layout positions.',
      'Remove emptyView when authoring graph content.');
  if (diagram.mixedView && diagram.type !== 'class' && diagram.type !== 'object')
    add('mixed-view-owner', 'mixedView', 'Mixed structural composition requires a Class or Object view.');
  const allowed = diagram.mixedView ? mixedViewNotation : backend.notation[diagram.type];
  const allowsNode = (kind: GraphDiagram['nodes'][number]['kind']) => backend.allowsNode(diagram.type, kind, diagram.mixedView);
  const allowsEdge = (kind: GraphDiagram['edges'][number]['kind']) => backend.allowsEdge(diagram.type, kind, diagram.mixedView);
  const checkMultiplicity = (value: string, path: string) => {
    const result = parseMultiplicity(value, diagram.umlVersion);
    if (!result.ok) add(result.reason === 'syntax' ? 'multiplicity' : 'multiplicity-' + result.reason,
      path, 'Invalid multiplicity "' + value + '".', result.message);
    return result;
  };
  const templateOwners = ['class', 'interface', 'enumeration', 'datatype', 'association-class'];
  const regionChildren = new Map<string, GraphDiagram['nodes']>();
  for (const node of diagram.nodes) if (node.parent) {
    const children = regionChildren.get(node.parent) ?? [];
    children.push(node);
    regionChildren.set(node.parent, children);
  }
  const boundaryOwners = stateBoundaryOwners(diagram);
  const nodes = new Map<string, GraphDiagram['nodes'][number]>();
  for (const [index, node] of diagram.nodes.entries()) {
    const description = node.descriptionShape && descriptionShapeDefinitions[node.descriptionShape];
    const structuralGroup = node.kind === 'group' && (description || allowsEdge('view-connection'));
    if (!structuralGroup && !allowsNode(node.kind)) {
      add('notation', `nodes.${index}.kind`, `${node.kind} is not supported in ${diagram.type} diagrams for UML ${diagram.umlVersion}.`,
        `Use one of: ${allowed.nodes.join(', ')}.`);
    }
    if (nodes.has(node.id)) add('duplicate-id', `nodes.${index}.id`, `Duplicate node ID "${node.id}".`);
    const nodePath = `nodes.${index}`;
    if (node.stateNotation && node.kind !== 'state')
      add('state-notation-owner', nodePath + '.stateNotation', 'State display stencils require a State vertex.',
        'Use a state node with stateNotation, or use the entry-point and exit-point kinds.');
    const symbol = stateSymbol(node);
    if (symbol) {
      if (regionChildren.has(node.id))
        add('state-symbol-container', nodePath + (node.stateNotation ? '.stateNotation' : '.kind'), 'A State symbol is a leaf.',
          'Keep the containing State as a box and put the symbol inside it.');
      if (node.stateNotation && stateSymbolDefinitions[symbol].boundary && !boundaryOwners.has(node.id))
        add('state-symbol-owner', nodePath + '.parent', 'A boundary stencil needs a containing State or Region.',
          'Set a composite State, Region or State frame as the owner.');
      if (node.body.length || node.attributes.length || node.operations.length || node.constraints.length)
        add('state-symbol-body', nodePath, 'This symbol view retains authored rows in the model and omits them from the drawing.',
          'Use a State box when behavior or constraints need to be displayed.', 'warning');
    }
    if (diagram.mixedView && mixedStateKinds.includes(node.kind) && regionChildren.has(node.id))
      add('mixed-state-container', nodePath, 'Mixed views keep State vertices flat.',
        'Place composite States with their Regions and transitions in a separate State diagram.');
    if (node.visibility && (node.kind === 'object' || node.classifierSymbol || node.interfaceNotation === 'circle' ||
      !boxedClassifierKinds.some(kind => kind === node.kind)))
      add('classifier-visibility-owner', nodePath + '.visibility', 'Displayed classifier visibility requires a classifier box.',
        'Use a classifier box. Member visibility is recorded independently on each member.');
    const bareControl = node.kind === 'synchronization' || node.kind === 'split' || node.kind === 'split-merge';
    if ((bareControl || node.kind === 'flow-connector') && (node.body.length || node.attributes.length || node.operations.length))
      add('flow-control-compartment', nodePath, 'Synchronization bars, split junctions and connector circles have no member compartments.',
        'Use constraints for external specifications or a separate action for content.');
    if (bareControl && node.label)
      add('flow-control-label', nodePath + '.label', 'A workflow synchronization or split has no internal caption.',
        'Use constraints for an external specification.');
    if (node.containerShape) {
      const path = nodePath + '.containerShape';
      if ((node.kind !== 'group' && node.kind !== 'swimlane') || diagram.swimlanes?.includes(node.id))
        add('container-shape', path, 'A container shape belongs to a local group or partition.',
          'Use a group or local swimlane node for the visual boundary.');
      if (node.descriptionShape)
        add('description-shape-conflict', nodePath + '.descriptionShape', 'A description stencil supplies its own boundary.',
          'Choose one shape field for the container.');
    }
    if (node.memberCompartments) {
      const path = nodePath + '.memberCompartments';
      if (!boxedClassifierKinds.some(kind => kind === node.kind) || node.descriptionShape || node.objectNotation || node.interfaceNotation)
        add('member-compartment-owner', path, 'Ordered member compartments require a classifier box or object instance.',
          'Use a classifier or object without a separate body stencil.');
      if (node.attributes.length || node.operations.length || node.body.length)
        add('member-compartment-conflict', path, 'Use ordered member compartments or the standard attributes, operations and body arrays.',
          'Put the rows in one representation. Keep separate constraints in constraints.');
      node.memberCompartments.forEach((group, groupIndex) => group.rows.forEach((row, rowIndex) => {
        if (typeof row.member === 'object' && row.member.multiplicity !== undefined)
          checkMultiplicity(row.member.multiplicity, path + '.' + groupIndex + '.rows.' + rowIndex + '.member.multiplicity');
      }));
    }
    if (node.noteShape && node.kind !== 'note')
      add('note-shape', nodePath + '.noteShape', 'Only a note can declare a note shape.');
    if (node.classifierNotation) {
      const required = classifierNotationDefinitions[node.classifierNotation].kind;
      if (node.kind !== required || node.interfaceNotation === 'circle')
        add('classifier-notation-owner', nodePath + '.classifierNotation',
          `The ${node.classifierNotation} box notation requires a ${required} classifier.`,
          'Use the classifier builder or its documented semantic kind; compact circles and unrelated UML elements use separate notation.');
    }
    if (description) {
      const path = `${nodePath}.descriptionShape`;
      if (node.container && !description.nestable)
        add('container-owner', `${nodePath}.container`, 'This element cannot declare a containment scope.',
          'Use a package, component, ordinary State or nestable structural stencil; compact symbols and maps remain leaves.');
      // UML 2.5.1 §19.4.4 gives Device and ExecutionEnvironment the same
      // Node silhouette with distinct keywords and semantic identities.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      const deploymentNode = node.descriptionShape === 'node' && node.kind === 'execution-environment';
      if ((node.kind !== 'group' && node.kind !== description.kind && !deploymentNode) || !allowsEdge('view-connection'))
        add('description-shape-owner', path, 'Structural stencils require an explicit UML identity or an opaque group in a structural graph.',
          'Use description(shape,id,label,options), or group presentation without claiming a UML metaclass.');
      if (node.classifierSymbol || node.objectNotation || node.templateParameters)
        add('description-shape-conflict', path, 'A structural stencil has its own silhouette and prose layout.',
          'Keep classifier/activity/map presentation fields on separate elements.');
      if (!description.nestable && regionChildren.has(node.id))
        add('description-container', path, 'This structural symbol does not contain child elements.',
          'Use a nestable stencil such as cloud, file, folder or frame.');
      if (node.attributes.length || node.operations.length || node.body.length)
        add('description-members', nodePath, 'Structural descriptions use prose sections rather than classifier members.',
          'Put prose in descriptionSections; keep attributes and operations on classifier nodes.');
    }
    if (node.descriptionSections && !description)
      add('description-sections-owner', `${nodePath}.descriptionSections`, 'Description sections require a structural stencil, use case or actor.',
        'Use literal prose sections; classifier bodies use memberCompartments.');
    // PlantUML Object Diagram, “Display JSON Data on Class or Object
    // diagram”. Display objects own a value tree independently of UML
    // Instances, members and ports. https://plantuml.com/object-diagram
    if (node.objectNotation && (node.kind !== 'object' || (diagram.type !== 'object' && diagram.type !== 'class')))
      add('map-owner', `${nodePath}.objectNotation`, 'Map/JSON presentation requires an object data panel in an object, class or state view.');
    if (node.objectNotation === 'json') {
      if (!node.jsonData)
        add('json-data-required', `${nodePath}.jsonData`, 'JSON presentation requires explicit data.',
          'Use a typed null value for null, or an object/array tree for structured data.');
      if (node.attributes.length || node.operations.length || node.body.length ||
          node.templateParameters || node.ports.length || node.mapEntries || regionChildren.has(node.id))
        add('json-data-body', nodePath, 'JSON views use an ordered data tree rather than classifier members, child UML elements, map entries, templates or ports.',
          'Put nested data in jsonData; keep UML elements in a separate container.');
    } else if (node.jsonData) {
      add('json-data-owner', `${nodePath}.jsonData`, 'JSON data requires objectNotation json.',
        'Use the json builder or an object with JSON presentation.');
    }
    if (node.mapEntries && node.objectNotation !== 'map')
      add('map-owner', `${nodePath}.mapEntries`, 'Map entries require objectNotation map.');
    if (node.objectNotation === 'map') {
      if (node.container)
        add('container-owner', `${nodePath}.container`, 'A Map panel has its own table scope.',
          'Place the panel and its related elements in a separate container.');
      if (node.attributes.length || node.operations.length || node.body.length || node.templateParameters || node.ports.length)
        add('map-body', nodePath, 'Map panels require keyed entries.',
          'Put cells in mapEntries. Use separate classifiers for members, templates or ports.');
      const keys = new Set<string>();
      for (const [index, { key }] of (node.mapEntries ?? []).entries()) {
        if (keys.has(key)) add('map-key', `${nodePath}.mapEntries.${index}.key`, 'Map keys must be unique and are case-sensitive.',
          'Keep one row per exact key.');
        keys.add(key);
      }
    }
    if (node.stereotype !== undefined && node.stereotypes !== undefined) {
      add('stereotype-conflict', `nodes.${index}.stereotypes`, 'A node cannot specify both single and ordered stereotype labels.',
        'Use stereotype for one label or stereotypes for ordered labels.');
    }
    for (const key of Object.keys(node.bodyPresentations ?? {})) {
      if (Number(key) >= node.body.length) {
        add('member-presentation-reference', `nodes.${index}.bodyPresentations.${key}`,
          'This presentation refers to a missing body row.', 'Use a zero-based index of an existing body row.');
      }
    }
    if (node.headerFillStyle && (!boxedClassifierKinds.some(kind => kind === node.kind) || node.interfaceNotation === 'circle')) {
      add('header-fill-owner', `nodes.${index}.headerFillStyle`, 'Header section fills require a classifier or object box.',
        'Use a classifier or object box with a rectangular header section.');
    }
    if (node.interfaceNotation && (node.kind !== 'interface' || (diagram.type !== 'class' && !diagram.mixedView))) {
      add('interface-circle-owner', `nodes.${index}.interfaceNotation`, 'Circle classifier notation requires an interface in a class or mixed object view.',
        'Use an interface node in a class diagram; component views have provided/required interface nodes.');
    }
    const ownsSymbol = node.classifierSymbol === 'diamond' ? node.kind === 'association'
      : node.kind === 'provided-interface' || node.kind === 'interface' && node.interfaceNotation === 'circle';
    if (node.classifierSymbol && (!ownsSymbol || node.classifierNotation)) {
      add('classifier-symbol-owner', `nodes.${index}.classifierSymbol`, 'Named circles require a compact interface; diamonds require an association node.',
        'Use an association diamond in a Class or Object view. Named circles use a Class interface or a provided-interface node.');
    }
    if (node.kind === 'association' && (node.attributes.length || node.operations.length || node.body.length ||
      node.memberCompartments || node.constraints.length)) {
      add('association-symbol-body', `nodes.${index}`, 'Association junctions have no displayed member or constraint compartments.',
        'Use a separate association-class box for members, or attach a Comment to the junction.');
    }
    for (const compartment of ['attributes', 'operations'] as const) {
      for (const [memberIndex, member] of node[compartment].entries()) {
        if (typeof member !== 'string' && member.multiplicity !== undefined)
          checkMultiplicity(member.multiplicity, `nodes.${index}.${compartment}.${memberIndex}.multiplicity`);
      }
    }
    const hasUmlPorts = node.ports.some(port => port.notation !== 'boundary');
    if (hasUmlPorts && !backend.profile.capabilities.ports)
      add('uml-version-feature', `nodes.${index}.ports`, `Native UML ${diagram.umlVersion} port notation is not implemented.`,
        'Use an ordinary structural relationship, or request a separately supported UML 2 model.');
    const templatePath = `nodes.${index}.templateParameters`;
    if (node.templateParameters && !templateOwners.includes(node.kind)) {
      add('template-owner', templatePath, 'Template parameters require a classifier box.');
    }
    if (node.templateCaption && !node.templateParameters) {
      add('template-caption-owner', `nodes.${index}.templateCaption`, 'A template caption requires parameter labels.');
    }
    if (node.templateParameters && node.interfaceNotation === 'circle') {
      add('interface-circle-template', templatePath, 'Template parameters require the rectangular Interface notation.');
    }
    const portIds = new Set<string>();
    for (const [portIndex, port] of node.ports.entries()) {
      if (portIds.has(port.id)) add('duplicate-port', `nodes.${index}.ports.${portIndex}.id`, `Duplicate port "${port.id}".`);
      portIds.add(port.id);
      if (port.notation === 'boundary' && (!isBoundaryPortOwner(node) || !allowsEdge('view-connection')))
        add('invalid-boundary-port-owner', `nodes.${index}.ports.${portIndex}.notation`,
          'Boundary anchors require a supported structural container or deployment stencil.',
          'Use a package or artifact, or description(shape, ...) for a supported nestable deployment stencil; these anchors carry presentation semantics.');
      if (port.stereotype !== undefined && port.stereotypes !== undefined)
        add('stereotype-conflict', `nodes.${index}.ports.${portIndex}.stereotypes`,
          'A port cannot specify both single and ordered stereotype labels.', 'Use stereotype for one label or stereotypes for ordered labels.');
    }
    if (hasUmlPorts && !umlPortOwners.has(node.kind)) {
      add('invalid-port-owner', `nodes.${index}.ports`, 'Ports require a class, component, part, or deployment node.',
        'For a presentation container use notation: boundary and view-connection relationships.');
    }
    nodes.set(node.id, node);
  }

  const relationshipIds = new Set(diagram.edges.flatMap(edge => edge.id !== undefined && edge.kind !== 'annotation' ? [edge.id] : []));
  const calloutEdges = new Map(diagram.nodes.filter(node => node.noteShape === 'callout' && !node.attachment)
    .map(node => [node.id, [] as DiagramEdge[]]));
  if (calloutEdges.size) for (const edge of diagram.edges) {
    calloutEdges.get(edge.from)?.push(edge);
    if (edge.to !== edge.from) calloutEdges.get(edge.to)?.push(edge);
  }
  for (const [index, node] of diagram.nodes.entries()) {
    const attachment = node.attachment;
    const attachmentPath = 'nodes.' + index + '.attachment';
    if (attachment && node.kind !== 'note') add('note-attachment', attachmentPath, 'Only a note can declare a note attachment.');
    if (attachment && 'edge' in attachment && !relationshipIds.has(attachment.edge))
      add('note-attachment', attachmentPath + '.edge', 'A relationship note must identify an existing non-annotation edge ID.',
        'Set id on the relationship and reference it with attachment.edge.');
    if (attachment && 'of' in attachment) {
      const [owner, port] = attachment.of.split('.');
      const target = nodes.get(owner!);
      if (!target) add('note-attachment', attachmentPath + '.of',
        'A note attachment must identify an existing element or declared port.',
        'Use a stable node ID or a declared owner.port identity.');
      else if (port && !target.ports.some(entry => entry.id === port)) add('note-port', attachmentPath + '.of',
        'A port note must identify a declared owner.port endpoint.');
      if (attachment.member !== undefined) {
        const path = attachmentPath + '.member';
        if (port) add('note-target', path, 'A note selects a member or a port.');
        if (target && !boxedClassifierKinds.some(kind => kind === target.kind))
          add('note-member-owner', path, 'A member note requires a classifier or object instance.');
        if (attachment.position === 'top' || attachment.position === 'bottom')
          add('note-member-side', attachmentPath + '.position', 'Member notes use left or right placement.');
        if (target && !selectedMember(target, attachment.member))
          add('note-member-unresolved', path, 'No member matches this case-sensitive selector. The note is omitted from the rendered view.',
            'Use an existing member name or a quoted full operation signature.', 'warning');
      }
      const visited = new Set([node.id]);
      for (let current = target; current?.kind === 'note';) {
        if (visited.has(current.id)) {
          add('note-attachment-cycle', attachmentPath + '.of', 'Positioned notes must not form an attachment cycle.',
            'Use one attachment path back to a whole element.');
          break;
        }
        visited.add(current.id);
        if (visited.size > 32) {
          add('note-attachment-depth', attachmentPath + '.of', 'A positioned note chain exceeds 32 levels.');
          break;
        }
        const next = current.attachment;
        current = next && 'of' in next ? nodes.get(next.of.split('.', 1)[0]!) : undefined;
      }
    }
    if (node.noteShape === 'callout') {
      const incident = calloutEdges.get(node.id);
      const link = incident?.length === 1 && incident[0]?.kind === 'annotation' ? incident[0] : undefined;
      const target = link && nodes.get(link.from === node.id ? link.to : link.from);
      if (attachment ? attachment.floating : !target || target.kind === 'note')
        add('note-shape', 'nodes.' + index + '.noteShape', 'A callout requires a non-floating attachment or one annotation to a whole non-note element.',
          'Use folded notes for floating notes, multiple connections or note-to-note paths.');
    }
    if (node.activityShape && (!['activity', 'flowchart', 'interaction-overview'].includes(diagram.type) ||
      !['action', 'process'].includes(node.kind)))
      add('activity-shape-owner', `nodes.${index}.activityShape`, 'Activity stencils require a workflow action or Flowchart process.');
    if (node.actionType && node.activityShape)
      add('action-type-shape', `nodes.${index}.activityShape`, 'Specialized UML Actions supply their own notation.',
        'Choose actionType for a semantic specialization or activityShape for a stencil.');
    if (node.actionType && (node.kind !== 'action' || !['activity', 'interaction-overview'].includes(diagram.type)))
      add('action-type-owner', `nodes.${index}.actionType`, 'A UML action specialization requires an activity Action.',
        'Use a workflow action to select an event or signal operation.');
    if (node.objectNodeNotation && node.kind !== 'object-node')
      add('object-node-notation-owner', `nodes.${index}.objectNodeNotation`, 'Signal object notation requires a UML ObjectNode.');
    if ((node.activityShape || node.actionType || node.kind === 'object-node') &&
      (node.attributes.length || node.operations.length || node.body.length || node.memberCompartments || node.templateParameters))
      add('activity-shape-body', `nodes.${index}`, 'Activity symbols do not have classifier member compartments or template signatures.',
        'Put the activity text in label and constraints.');
    if (node.outgoingLabel && (node.kind !== 'decision' || !['activity', 'flowchart', 'interaction-overview'].includes(diagram.type)))
      add('outgoing-label-owner', `nodes.${index}.outgoingLabel`, 'An outgoing branch label requires a workflow decision.',
        'Use outgoingLabel for an unconnected branch and edge captions on connected branches.');
    if (node.outgoingLabelStyle && !node.outgoingLabel)
      add('outgoing-label-style', `nodes.${index}.outgoingLabelStyle`, 'Outgoing label typography requires an outgoingLabel.');
    if (node.parent === undefined) continue;
    const path = `nodes.${index}.parent`;
    const parent = nodes.get(node.parent);
    if (parent === undefined) add('unknown-parent', path, `Unknown parent "${node.parent}".`);
    else if (!canContainGraphNode(parent))
      add('invalid-parent', path, `${parent.kind} cannot contain elements.`);
    const ancestors = new Set([node.id]);
    let next = parent;
    while (next) {
      if (ancestors.has(next.id)) {
        add('containment-cycle', path, 'Containment must not contain a cycle.');
        break;
      }
      ancestors.add(next.id);
      next = next.parent === undefined ? undefined : nodes.get(next.parent);
    }
  }

  for (const [index, node] of diagram.nodes.entries()) {
    if (node.regionLayout !== undefined && (diagram.type !== 'state' || !['state', 'group'].includes(node.kind) ||
      !(regionChildren.get(node.id)?.length) || regionChildren.get(node.id)!.some(child => child.kind !== 'region'))) {
      add('state-region-layout', `nodes.${index}.regionLayout`, 'An arranged state frame requires direct Region children.');
    }
  }

  diagnostics.push(...conditionalChainDiagnostics(diagram, nodes));
  diagnostics.push(...flowAnchorDiagnostics(diagram, nodes, canContainGraphNode));

  const affinities = diagram.layoutGroups?.map(group => new Set(group.members));
  diagram.layoutGroups?.forEach((group, index) => {
    const path = `layoutGroups.${index}`;
    const seen = new Set<string>();
    for (const [memberIndex, id] of group.members.entries()) {
      const member = path + '.members.' + memberIndex;
      if (!nodes.has(id)) add('layout-group-reference', member, `Unknown layout member "${id}".`,
        'Use an existing node ID for each layout member.');
      if (seen.has(id)) add('layout-group-duplicate', member, 'A layout group cannot repeat a member.',
        'List each node once in a group. Nested groups may share members.');
      seen.add(id);
    }
    if (diagram.swimlanes || group.members.some(id => nodes.get(id)?.kind === 'region'))
      add('layout-group-fixed', path, 'Fixed lane or Region placement takes precedence over layout groups.',
        'Use ordinary compartments for unconstrained layout groups.', 'warning');
    for (let later = index + 1; later < affinities!.length; later++) {
      if (partiallyOverlap(affinities![index]!, affinities![later]!)) add('layout-group-overlap', path,
        'This group partially overlaps a later group that takes precedence for those members.',
        'Use disjoint or nested member sets to preserve every grouping request.', 'warning');
    }
  });

  const resolveEndpoint = (value: string, path: string, kind: DiagramEdge['kind']) => {
    const [id, portId] = value.split('.');
    const node = nodes.get(id!);
    if (!node) add('unknown-endpoint', path, `Unknown node "${id}".`, 'Declare the node before rendering.');
    else if (portId) {
      const port = node.ports.find(candidate => candidate.id === portId);
      if (!port) add('unknown-port', path, `Unknown port "${value}".`, 'Declare it in the node’s ports array.');
      // UML 2.5.1 §11.3.3.1 supplies the semantic Port contract.
      // Only presentation edges and Comment annotations target a visual anchor.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      else if (port.notation === 'boundary' && kind !== 'view-connection' && kind !== 'annotation')
        add('boundary-port-relationship', path,
          'A presentation boundary anchor cannot be a semantic UML relationship endpoint.',
          'Use view-connection for displayed arrows; use semantic element identities for UML relationships.');
    }
    return node;
  };
  const lanes = new Set(diagram.swimlanes);
  if (diagram.layoutOptions?.swimlaneFrames !== undefined && !['activity', 'flowchart', 'interaction-overview'].includes(diagram.type))
    add('swimlane-layout', 'layoutOptions.swimlaneFrames', 'Swimlane frames require a workflow diagram.',
      'Use an Activity, Flowchart or Interaction Overview with arranged lanes.');
  if (diagram.layoutOptions?.swimlaneWidth !== undefined && !['activity', 'flowchart', 'interaction-overview'].includes(diagram.type))
    add('swimlane-layout', 'layoutOptions.swimlaneWidth', 'Swimlane sizing requires a workflow diagram.',
      'Use an Activity, Flowchart or Interaction Overview with arranged lanes.');
  if (diagram.swimlanes && !['activity', 'flowchart', 'interaction-overview'].includes(diagram.type)) {
    add('swimlane-layout', 'swimlanes', 'Swimlanes require an Activity, Flowchart or Interaction Overview diagram.');
  }
  diagram.swimlanes?.forEach((id, index) => {
    const lane = nodes.get(id);
    if (lane?.kind !== 'swimlane' || lane.parent !== undefined || diagram.swimlanes!.indexOf(id) !== index) {
      add('swimlane-layout', `swimlanes.${index}`, 'Each lane must identify a distinct root swimlane node.');
    }
  });
  if (diagram.swimlanes) {
    const cells = workflowLaneCells(diagram.nodes, lanes);
    for (const [index, node] of diagram.nodes.entries()) {
      if (!lanes.has(node.id) && !cells.has(node.id) && !externalWorkflowNote(diagram, node))
        add('swimlane-ownership', `nodes.${index}.parent`, 'An arranged view requires a lane owner or a root note with an attachment.',
          'Set parent to a lane or a container inside it. For an external note, declare its attachment.');
    }
  }

  validateWorkflowPartitions(diagram, lanes, nodes, add);

  const edgeIds = new Set<string>();
  const associationClassLinks = new Map<string, number>();
  const associationKinds = ['association', 'directed-association', 'aggregation', 'composition'];
  const viewEndKinds = [...associationKinds, 'link', 'connector', 'assembly', 'view-connection'];
  const flowEndKinds = ['filled-arrow', 'notched-arrow', 'half-arrow-clockwise', 'half-arrow-counterclockwise'];
  const navigationKinds = [...associationKinds, 'link', 'view-connection', 'dependency'];
  const linkClass = (id: string) => associationClassLinks.set(id, (associationClassLinks.get(id) ?? 0) + 1);
  const idsByName = new Map<string, string>();
  for (const [index, node] of diagram.nodes.entries()) {
    const key = qualifiedNameKey(nodeQualifiedName(node));
    const prior = idsByName.get(key);
    if (prior !== undefined && prior !== node.id) {
      add('duplicate-qualified-name', `nodes.${index}.qualifiedName`, 'Two node IDs have the same qualified name.',
        'Use distinct name segments or reuse one semantic identity in this diagram.');
    }
    idsByName.set(key, node.id);
  }
  diagram.viewRules?.forEach((rule, index) => {
    const path = `viewRules.${index}`;
    if (rule.selector.kind === 'id' && !nodes.has(rule.selector.value)) {
      add('view-reference', `${path}.selector.value`, `Unknown view target "${rule.selector.value}".`,
        'Use an existing stable node ID. Tags and stereotypes may match no nodes.');
    }
    const selector = rule.selector;
    const memberArea = rule.area === 'attributes' || rule.area === 'operations' || rule.area === 'members';
    if (selector.kind === 'port') {
      if (!nodes.get(selector.owner)?.ports.some(port => port.id === selector.value))
        add('view-reference', `${path}.selector.value`, 'Unknown owned port view target.',
          'Use an existing owner ID and one of its declared port IDs.');
      if (memberArea || rule.area === 'spot')
        add('view-rule', path, 'Ports have no member compartments or classifier spots.',
          'Use an element visibility rule for the owned port.');
    }
    if ((rule.action === 'remove' || rule.action === 'restore') &&
      (rule.area !== 'element' || rule.empty !== undefined || rule.visibility))
      add('view-rule', path, 'Remove/restore operate on whole elements.', 'Use hide/show for member areas.');
    if ((rule.empty !== undefined || rule.visibility) && !memberArea)
      add('view-rule', path, 'Empty/visibility filters require an attribute, operation or member area.');
    if (rule.empty !== undefined && rule.visibility)
      add('view-rule', path, 'Empty compartment and member visibility filters must be separate ordered rules.');
  });

  const retainedOwners = new Set<string>();
  diagram.viewOptions?.retainHiddenFrames?.forEach((frame, index) => {
    const path = `viewOptions.retainHiddenFrames.${index}.owner`;
    const owner = nodes.get(frame.owner);
    if (!owner || !canContainGraphNode(owner) || !owner.container && !regionChildren.has(frame.owner))
      add('view-frame-reference', path, 'A retained frame must identify an existing container.',
        'Use an existing populated or explicit empty container ID.');
    if (retainedOwners.has(frame.owner))
      add('view-frame-duplicate', path, 'A retained frame owner cannot be listed twice.',
        'Keep one retention policy per container.');
    retainedOwners.add(frame.owner);
    if (diagram.viewOptions?.hiddenAncestors !== 'mask')
      add('view-frame-policy', path, 'Frame retention requires containment masking.',
        'Set viewOptions.hiddenAncestors to mask.');
  });

  for (const [index, edge] of diagram.edges.entries()) {
    const path = `edges.${index}`;
    if (edge.guardDisplay !== undefined && edge.guard === undefined) {
      add('guard-display-owner', `${path}.guardDisplay`, 'Guard display requires a guard on the same relationship.',
        'Keep an ordinary caption in label; use guardDisplay only to present an existing guard.');
    }
    if ((edge.sourceDecoration || edge.targetDecoration) && (diagram.type !== 'state' || edge.kind !== 'transition')) {
      add('transition-decoration-owner', path, 'Circle and circled-cross adornments require a State transition.',
        'Keep transition kind and logical vertices; structural association ends use endNotation.');
    }
    const noteAnnotation = edge.kind === 'annotation' && [edge.from, edge.to].some(endpoint =>
      nodes.get(endpoint.split('.', 1)[0]!)?.kind === 'note');
    if (edge.endNotation !== undefined) {
      const structural = viewEndKinds.includes(edge.kind);
      const flow = (edge.kind === 'control-flow' || edge.kind === 'object-flow') &&
        Object.values(edge.endNotation).every(end => end === undefined || flowEndKinds.includes(end));
      if (!structural && !flow && !noteAnnotation) add('end-notation-owner', path + '.endNotation',
        'Explicit end views require a structural association/link, component connector, flow head, note annotation or view connection.',
        'Flow ends accept only filled/notched or half arrow views. Keep true inheritance, transitions and dependencies distinct; note annotation heads are presentation.');
    }
    const interfaceConnector = edge.interfaces && (edge.kind === 'connector' || edge.kind === 'assembly');
    if (edge.navigation !== undefined && !navigationKinds.includes(edge.kind) && !interfaceConnector && !noteAnnotation) {
      add('navigation-kind', path + '.navigation',
        'Navigation requires an association, whole-part link, dependency, view connection or note annotation.',
        'Note annotation heads are presentation. Omit navigation on inheritance, realization, transitions or annotations without note endpoints.');
    }
    if (!allowsEdge(edge.kind)) {
      add('notation', `${path}.kind`, `${edge.kind} is not supported in ${diagram.type} diagrams.`,
        `Use one of: ${allowed.edges.join(', ')}.`);
    }
    if (edge.kind === 'view-connection') {
      for (const field of ['guard', 'guardDisplay', 'trigger', 'effect', 'sequence'] as const) {
        if (edge[field] === undefined) continue;
        add('view-connection-semantics', path + '.' + field, 'A view connection has no execution or message semantics.',
          'Keep displayed text in label/sourceRole/targetRole, or choose a semantic relationship kind.');
      }
    }
    // State synchronization conditions follow UML 2.5.1 §14.5.11.8
    // and the corresponding UML 1.4/1.5 §2.12 state-machine roles.
    if (diagram.type === 'state' && edge.kind === 'transition' &&
      backend.rules.forbidsSynchronizationConditions(nodes.get(edge.from)?.kind, nodes.get(edge.to)?.kind)) {
      for (const field of ['guard', 'trigger'] as const) if (edge[field] !== undefined)
        add('state-synchronization-transition', path + '.' + field,
          'Transitions out of a state-machine fork or into a join cannot have guards or triggers.',
          'Put conditions or events on an ordinary state transition.');
    }
    for (const field of ['sourceMultiplicity', 'targetMultiplicity'] as const) {
      const value = edge[field];
      if (value === undefined) continue;
      const bounds = checkMultiplicity(value, path + '.' + field);
      if (bounds.ok && edge.kind === 'composition' && field === 'sourceMultiplicity') {
        const valid = bounds.ranges.every(range => range.upper !== '*' && BigInt(range.upper) <= 1n) &&
          (backend.rules.compositeUpper !== 'exactly-one' || bounds.ranges.some(range => range.upper === '1'));
        if (!valid) add('composition-multiplicity', path + '.' + field,
          'A part may belong to at most one composite whole.',
          'Restrict the multiplicity at the diamond end to 1 or 0..1; UML 1.5 requires maximum upper bound 1.');
      }
    }
    if ((edge.sourceMultiplicity !== undefined || edge.targetMultiplicity !== undefined) &&
      !['association', 'directed-association', 'aggregation', 'composition', 'link'].includes(edge.kind)) {
      add('multiplicity-kind', path, 'Multiplicity is only supported on associations and links.',
        edge.kind === 'view-connection' ? 'For view connections, use sourceRole/targetRole for literal end labels.'
          : 'Use sourceRole or targetRole for literal captions on other relationships.');
    }
    if (edge.kind !== 'annotation' && (lanes.has(edge.from) || lanes.has(edge.to))) {
      add('swimlane-endpoint', path, 'Connect workflow nodes inside lanes.');
    }
    if (edge.id !== undefined) {
      if (edgeIds.has(edge.id)) add('duplicate-id', `${path}.id`, `Duplicate edge ID "${edge.id}".`);
      edgeIds.add(edge.id);
    }
    if (edge.kind !== 'annotation' && (nodes.get(edge.from)?.partitionGroup || nodes.get(edge.to)?.partitionGroup))
      add('partition-group-endpoint', path, 'A shared partition slice groups workflow elements.',
        'Connect the actions or control nodes inside the participating slices.');
    const source = resolveEndpoint(edge.from, `${path}.from`, edge.kind);
    const target = resolveEndpoint(edge.to, `${path}.to`, edge.kind);
    for (const [field, endpoint, owner] of [
      ['sourceHistory', edge.from, source], ['targetHistory', edge.to, target],
    ] as const) if (edge[field] !== undefined) {
      const children = owner && regionChildren.get(owner.id);
      if (diagram.type !== 'state' || edge.kind !== 'transition' || owner?.kind !== 'state' || endpoint !== owner.id ||
          !children || children.length < 2 || children.some(child => child.kind !== 'region')) {
        add('state-history-selector', path + '.' + field, 'A composite History selector requires a transition endpoint naming an orthogonal State.',
          'Use an owned history/deep-history vertex for a specific Region or sequential composite.');
      }
    }
    if (edge.kind !== 'annotation' && (source?.attachment || target?.attachment))
      add('note-attachment-flow', path, 'A positioned note can only participate in an annotation connection.',
        'Connect workflow or relationship ends to their declared elements.');
    for (const [end, owner] of [['from', source], ['to', target]] as const) {
      const field = end === 'from' ? 'fromMember' : 'toMember';
      const selector = edge[field];
      if (selector === undefined) continue;
      const at = path + '.' + field;
      if (!owner || !memberSelectorOwner(owner) || edge[end].includes('.'))
        add('member-endpoint-owner', at, 'Member receptions require a boxed classifier or ordinary object without a port suffix.',
          'Use fromEntry or toEntry for a map row. Connect to the whole element for JSON panels and compact symbols.');
      else if (!selectedMember(owner, selector)) add('member-endpoint-reference', at,
        `Unknown member fragment ${JSON.stringify(selector)}.`, 'Use a case-sensitive fragment from a displayed row.');
      if (edge[end === 'from' ? 'fromEntry' : 'toEntry'] !== undefined)
        add('member-endpoint-conflict', at, 'An end cannot select both a map entry and a classifier member.',
          'Choose one reception selector per end.');
      if (!['link', 'association', 'directed-association', 'aggregation', 'composition',
        'generalization', 'realization', 'dependency', 'annotation', 'view-connection'].includes(edge.kind))
        add('member-endpoint-kind', at, 'Member receptions require a structural relationship or annotation.');
    }
    for (const [end, owner] of [['from', source], ['to', target]] as const) {
      const field = end === 'from' ? 'fromEntry' : 'toEntry';
      const key = edge[field];
      if (key === undefined) continue;
      const entryPath = `${path}.${field}`;
      if (owner?.objectNotation !== 'map' || edge[end].includes('.'))
        add('map-entry-owner', entryPath, 'Entry endpoints require a map object, without a port suffix.');
      else if (!owner.mapEntries?.some(entry => entry.key === key))
        add('map-entry-reference', entryPath, `Unknown map key ${JSON.stringify(key)}.`,
          'Use an exact, case-sensitive key from mapEntries.');
      if (!['link', 'association', 'directed-association', 'dependency', 'view-connection'].includes(edge.kind))
        add('map-entry-kind', entryPath, 'Map row references require an object link, association, dependency or view connection.');
    }
    if (edge.interfaces) {
      const at = path + '.interfaces';
      for (const position of ['source', 'middle', 'target'] as const) {
        if (!edge.interfaces.fills?.[position]) continue;
        const fill = at + '.fills.' + position;
        if (!edge.interfaces[position]) add('interface-fill-target', fill,
          'An interface fill needs a symbol at that position.', 'Declare a source, middle or target interface glyph before assigning its fill.');
        else if (edge.interfaces[position] === 'required') add('interface-fill-unused', fill,
          'A required socket has no ball interior to fill.', 'Apply fills to provided or assembly symbols; sockets retain their independent outline.', 'warning');
      }
      const structural = ['class', 'component', 'composite-structure', 'deployment', 'use-case'].includes(diagram.type) &&
        ['association', 'connector', 'assembly'].includes(edge.kind);
      const instance = (diagram.type === 'class' || diagram.type === 'object') &&
        (edge.kind === 'association' || edge.kind === 'link') && (source?.kind === 'object' || target?.kind === 'object');
      const view = edge.kind === 'view-connection' && allowsEdge(edge.kind);
      if (!(structural || instance || view)) add('interface-notation', at,
        'Compact interface symbols require a structural relationship, instance link or view connection.',
        'Use a structural graph; instance and view decorations do not declare owned UML interfaces.');
      if (edge.associationClass || edge.sourceQualifiers || edge.targetQualifiers) add('interface-notation', at,
        'Compact interface symbols cannot share association-class/qualifier attachment geometry yet.',
        'Use a separate relationship for the interface view.');
    }
    if (edge.kind === 'control-flow' && (source?.kind === 'object-node' || target?.kind === 'object-node')) {
      add('object-node-flow', `${path}.kind`, 'ObjectNodes carry object flow rather than control flow.',
        'Use object-flow for a connection incident on an ObjectNode.');
    }
    if ((edge.kind === 'include' || edge.kind === 'extend') && (source?.kind !== 'usecase' || target?.kind !== 'usecase')) {
      add('usecase-relationship', path, `${edge.kind} must connect two use cases.`,
        'Connect two use cases with include/extend. Connect an actor to a use case with an association.');
    }
    const usesPort = edge.from.includes('.') || edge.to.includes('.');
    if (edge.associationClass !== undefined) {
      const attachment = `${path}.associationClass`;
      const box = nodes.get(edge.associationClass);
      linkClass(edge.associationClass);
      if (diagram.type !== 'class' || !associationKinds.includes(edge.kind)) {
        add('association-class-kind', attachment, edge.kind === 'view-connection'
          ? 'Association classes require a class-diagram association edge.'
          : 'An AssociationClass box attaches to an Association in a Class view.');
      }
      if (box?.kind !== 'association-class') {
        add('association-class-reference', attachment, edge.kind === 'view-connection'
          ? 'Reference a declared association-class node.' : 'Reference a declared AssociationClass box.');
      }
      if (box && (box === source || box === target)) {
        add('association-class-self', attachment, edge.kind === 'view-connection'
          ? 'An association class cannot be one of its own association endpoints.'
          : 'The AssociationClass box cannot also serve as one of this path’s endpoints.');
      }
      if (box && source && target && (source.parent !== box.parent || target.parent !== box.parent)) {
        add('association-class-container', attachment, 'An AssociationClass box and both ends require the same visual parent.');
      }
      if (source?.interfaceNotation === 'circle' || target?.interfaceNotation === 'circle') {
        add('interface-circle-attachment', attachment, 'Use rectangular Interface endpoints for an AssociationClass path.');
      }
    }
    if (edge.associationAttachment) {
      const attachment = `${path}.associationAttachment`;
      const box = nodes.get(edge.associationAttachment.node);
      if (diagram.type !== 'class' && diagram.type !== 'object' && !diagram.mixedView) {
        add('association-attachment-kind', attachment, 'Relationship box attachments require a Class or Object view.',
          'Use a Class or Object view with a boxed attachment.');
      }
      if (!box || !['class', 'association-class', 'interface', 'enumeration', 'datatype', 'object', 'stereotype', 'metaclass', 'package', 'group'].includes(box.kind)
        || box.classifierSymbol || box.interfaceNotation) {
        add('association-attachment-node', `${attachment}.node`, 'Reference a declared boxed classifier, object or structural scope.',
          'Use the identity of a complete box.');
      }
      if (edge.associationClass && edge.associationClass !== edge.associationAttachment.node) {
        add('association-attachment-conflict', attachment, 'The displayed attachment must reference this association class.',
          'Use the same box identity for the formal and displayed attachment.');
      }
      if (!associationKinds.includes(edge.kind) && !['link', 'dependency', 'realization', 'generalization'].includes(edge.kind)) {
        add('association-attachment-edge', attachment, 'A relationship box attaches to a structural relationship.',
          'Use an association, link or classifier relationship.');
      }
      if (edge.interfaces || source?.interfaceNotation || target?.interfaceNotation) {
        add('association-attachment-interface', attachment, 'Compact interface stems cannot carry relationship box attachments.',
          'Use full classifier boxes as the endpoints.');
      }
    }
    if (edge.kind === 'association-class-binding') {
      linkClass(edge.from);
      if (usesPort || source?.kind !== 'association-class' || target?.kind !== 'association') {
        add('association-class-binding', path, 'The binding connects an AssociationClass box to an Association diamond.');
      }
      if (edge.associationClass || edge.endAdornments || edge.style?.line === 'solid') {
        add('association-class-binding-display', path, 'Use an undirected dashed binding with terminal adornments on the Association legs.');
      }
    }
    for (const end of ['source', 'target'] as const) {
      const label = edge[`${end}QualifierLabel`];
      const qualifiers = edge[`${end}Qualifiers`];
      if (!qualifiers && label === undefined) {
        if (edge[`${end}QualifierTextStyle`]) {
          add('qualifier-style-orphan', `${path}.${end}QualifierTextStyle`, 'Add a qualifier caption or typed declarations before styling this end.');
        }
        continue;
      }
      const field = `${path}.${end}${qualifiers ? 'Qualifiers' : 'QualifierLabel'}`;
      const owner = end === 'source' ? source : target;
      const endpoint = end === 'source' ? edge.from : edge.to;
      if (qualifiers && label !== undefined) {
        add('qualifier-display-conflict', field, 'Choose ordered qualifier fields or a display caption for this end.');
      }
      if (qualifiers && (diagram.type !== 'class' || !associationKinds.includes(edge.kind))) {
        add('qualifier-kind', field, 'Qualifier declarations require a Class-diagram Association.');
      }
      if (label !== undefined && !['class', 'object'].includes(diagram.type)) {
        add('qualifier-display-kind', field, 'Qualifier captions require a Class or Object view.');
      }
      if (owner && (![...templateOwners, 'object'].includes(owner.kind) || owner.interfaceNotation === 'circle')) {
        add('qualifier-display-owner', field, 'Use a boxed Classifier or Object for the qualifier border.');
      }
      if (endpoint.includes('.')) {
        add('qualifier-port', field, 'A qualifier attaches directly to the owner border.');
      }
      if (edge.kind === 'association-class-binding') {
        add('association-class-binding-decoration', field, 'Put qualifiers on the Association path or legs.');
      }
      const names = new Set<string>();
      for (const [index, qualifier] of (qualifiers ?? []).entries()) {
        if (names.has(qualifier.name)) add('duplicate-qualifier', `${field}.${index}.name`, 'Each end needs distinct qualifier names.');
        names.add(qualifier.name);
        if (qualifier.multiplicity && !/^1(?:\.\.1)?$/.test(qualifier.multiplicity.trim())) {
          add('qualifier-multiplicity', `${field}.${index}.multiplicity`, 'Typed qualifier declarations support multiplicity 1..1.');
        }
      }
    }
    const instanceLink = source?.kind === 'object' || target?.kind === 'object';
    if (edge.linkNotation && (edge.kind !== 'link' || !instanceLink)) {
      add('link-notation-owner', `${path}.linkNotation`, 'A link view requires a link with an object endpoint in an object or mixed class view.',
        'Use true classifier relationship kinds between classifiers; object links may explicitly choose their displayed notation.');
    }
    if (diagram.mixedView && (edge.kind === 'generalization' || edge.realizationType === 'interface') &&
      [source, target].some(node => node && !mixedClassifierKinds.has(node.kind) && node.kind !== 'association')) {
      add('classifier-endpoint', path, 'This mixed relationship requires classifier endpoints.',
        'Use a view connection for a graphical link to a State vertex or description stencil.');
    }
    if (diagram.type === 'class' && instanceLink && edge.kind === 'generalization') {
      add('classifier-endpoint', path, 'This class relationship requires classifier endpoints, not packages, notes, states or groups.',
        'Use a link with linkNotation for instance presentation.');
    }
    if (edge.realizationType !== undefined && edge.kind !== 'realization') {
      add('realization-type-owner', `${path}.realizationType`, 'A realization type requires a true Realization relationship.');
    }
    if (edge.kind === 'realization' && edge.realizationType === 'interface') {
      if (target && target.kind !== 'interface') {
        add('interface-realization', `${path}.to`, 'InterfaceRealization requires an Interface supplier.');
      }
      if (source && !interfaceRealizationClient(source)) {
        add('interface-realization-source', `${path}.from`, 'InterfaceRealization requires a BehavioredClassifier client.');
      }
    }
    if (edge.kind === 'realization' && edge.realizationType !== 'interface') {
      for (const [end, node] of [['from', source], ['to', target]] as const) {
        if (node && !genericRealizationEndpoint(node))
          add('realization-endpoint', `${path}.${end}`, 'Generic Realization requires a supported NamedElement.',
            'Use a structural UML identity or a view connection for graphical endpoints.');
      }
    }
    if (usesPort && edge.kind === 'realization') {
      add('realization-endpoint', path, 'Realization connects semantic elements directly; ports are connector endpoints.', 'Reference the whole element identity.');
    }
    if (diagram.type === 'class' && usesPort && ['association', 'directed-association', 'aggregation', 'composition', 'generalization'].includes(edge.kind)) {
      add('classifier-endpoint', path, 'Class relationships connect classifiers directly; ports are connector endpoints.');
    }
    // UML 2.5.1 §§12.3.3.6 and 12.3.4. A definition may declare
    // several Extensions. Each one points from the Stereotype to one metaclass.
    if (edge.kind === 'extension' && (source?.kind !== 'stereotype' || target?.kind !== 'metaclass')) {
      add('profile-extension', path, 'An extension goes from a stereotype to a metaclass.');
    }
    if (edge.kind === 'generalization' && source?.kind === 'interface' && target && target.kind !== 'interface') {
      add('interface-generalization', path, 'An interface may only generalize another interface.');
    }
    if (edge.kind === 'generalization' && edge.from === edge.to) {
      add('self-generalization', path, 'An element cannot generalize itself.');
    }
  }

  for (const [index, node] of diagram.nodes.entries()) {
    if (node.kind === 'association-class' && associationClassLinks.get(node.id) !== 1) {
      add('association-class-link', `nodes.${index}`, 'Attach the AssociationClass box to exactly one Association path or diamond.');
    }
  }

  if (hasGeneralizationCycle(diagram)) add('generalization-cycle', 'edges', 'Generalization must not contain a cycle.');
  if (!diagram.nodes.length && !hasDocumentAnnotations(diagram) && !diagram.mainframe && !diagram.emptyView && !diagram.layoutGroups) {
    add('empty-diagram', 'nodes', 'Add at least one node.', 'Use emptyView: true only for an intentional empty graph body.');
  }
  diagnostics.push(...implementationDiagnostics(diagram, nodes, backend.rules.implementation));
  return { ok: !diagnostics.some(row => row.severity === 'error'), diagram, diagnostics };
}

export function parseModel(input: unknown): Diagram {
  const result = validateModel(input);
  if (!result.ok || !result.diagram) throw new DiagramError(result.diagnostics);
  return result.diagram;
}

function validateSequence(diagram: SequenceDiagram, backend: UmlBackend): ValidationResult {
  const diagnostics: Diagnostic[] = [];
  const add = (code: string, path: string, message: string, hint?: string, severity: Diagnostic['severity'] = 'error') => {
    diagnostics.push({ severity, code, path, message, ...(hint && { hint }) });
  };
  if (diagram.emptyView && (diagram.participants.length || diagram.events.length || diagram.numbering || diagram.boxes?.length))
    add('empty-view-content', 'emptyView', 'An empty sequence view cannot contain participants, events, boxes or numbering.',
      'Remove emptyView when adding interaction content.');
  if (!diagram.participants.length && !diagram.emptyView && !diagram.mainframe &&
      !(diagram.events.length === 0 && !diagram.numbering && hasDocumentAnnotations(diagram))) {
    add('sequence-empty-view', 'participants', 'A sequence needs visible participants or a mainframe-only view.',
      'Declare a participant, write a message to infer its participants, or supply a mainframe heading.');
  }
  if (!diagram.emptyView && diagram.participants.length && !visibleSequenceParticipants(diagram).length)
    add('sequence-empty-view', 'view.unlinked', 'Hiding unlinked participants leaves no visible lifelines.',
      'Use show unlinked, or reference at least one participant in a message, note, reference or execution.');
  const ids = new Set<string>();
  for (const [index, participant] of diagram.participants.entries()) {
    if (ids.has(participant.id)) add('duplicate-id', `participants.${index}.id`, `Duplicate participant "${participant.id}".`);
    ids.add(participant.id);
  }
  const check = (id: string, path: string) => {
    if (!ids.has(id)) add('unknown-participant', path, `Unknown participant "${id}".`);
  };
  const boxes = diagram.boxes ?? [];
  const memberships: Set<string>[] = [];
  for (const [index, box] of boxes.entries()) {
    const path = `boxes.${index}`;
    for (const [member, id] of box.participants.entries()) check(id, `${path}.participants.${member}`);
    const members = new Set(box.participants);
    if (members.size !== box.participants.length)
      add('sequence-box-participants', path + '.participants', 'A participant box cannot repeat participants.');
    // Two occupied scopes may be disjoint or nested. Treat equal
    // membership as valid so authored array order can break a tie.
    for (const [prior, other] of memberships.entries()) {
      const common = box.participants.filter(id => other.has(id)).length;
      if (common && common < Math.min(box.participants.length, boxes[prior]!.participants.length))
        add('sequence-box-overlap', path, `Participant boxes ${prior} and ${index} overlap without containment.`);
    }
    memberships.push(members);
  }
  const messages = new Set<string>();
  const active = new Map<string, number>();
  const lifetimes = resolveSequenceLifetimes(diagram);
  diagnostics.push(...sequenceControlDiagnostics(diagram));
  const validateMessage = (event: Extract<SequenceEvent, { type: 'message' }>, path: string) => {
    if (event.id !== undefined) {
      if (messages.has(event.id)) add('duplicate-id', `${path}.id`, `Duplicate message style ID "${event.id}".`,
        'Give each message a distinct style ID; reuse styleClasses for a shared paint.');
      messages.add(event.id);
    }
    const lifetime = messageLifecycle(event);
    const lifetimePath = event.lifecycle ? `${path}.lifecycle` : path;
    if (event.lifecycle && (event.kind === 'create' || event.kind === 'destroy') && event.kind !== event.lifecycle) {
      add('message-lifecycle', lifetimePath, 'The explicit lifetime change conflicts with the legacy message kind.',
        'Choose a call/reply kind and one lifetime change, or keep the matching legacy kind.');
    }
    if (typeof event.from !== 'string' && typeof event.to !== 'string') {
      add('message-endpoints', path, 'A message needs at least one participant endpoint.',
        'Declare a participant for the sending or receiving occurrence.');
    }
    for (const field of ['from', 'to'] as const) {
      const endpoint = event[field];
      const endpointPath = `${path}.${field}`;
      if (typeof endpoint !== 'string' && endpoint.kind !== 'boundary' && !backend.profile.capabilities.incompleteMessages)
        add('uml-version-feature', endpointPath + '.kind',
          `Found/lost message occurrences are not implemented for native UML ${diagram.umlVersion}.`,
          'Use an explicitly known legacy participant, or deliberately author a UML 2 scenario. Boundary view arrows do not imply a native UML Gate.');
      if (typeof endpoint === 'string') check(endpoint, endpointPath);
      else if ((endpoint.kind === 'found' && field === 'to') || (endpoint.kind === 'lost' && field === 'from')) {
        add('message-endpoint-role', endpointPath + '.kind', 'A found end is a sender; a lost end is a receiver.',
          'Keep the known occurrence on its participant and the unknown occurrence at the matching message end.');
      }
    }
    // UML 2.5.1 §17.4.4.1 represents the unknown end of a found or lost
    // message with a solid dot. Its known end still accepts a head.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const notation = event.notation;
    if (notation && (
      typeof event.from !== 'string' && event.from.kind !== 'boundary' && (notation.sourceHead || notation.sourceDecoration) ||
      typeof event.to !== 'string' && event.to.kind !== 'boundary' && (notation.targetHead || notation.targetDecoration)
    )) {
      add('message-endpoint-notation', path + '.notation', 'An unknown occurrence uses its UML solid dot.',
        'Apply head and decoration overrides only to known participants or boundary view ends.');
    }
    if (lifetime && typeof event.to !== 'string') {
      add('message-lifecycle-endpoint', lifetimePath, 'Creation and destruction require a participant receiver.',
        'External endpoints do not have a participant lifetime.');
    }
    if (lifetime === 'destroy' && typeof event.to === 'string') active.delete(event.to);
    if (event.slant && typeof event.from === 'string' && event.from === event.to) {
      add('sequence-self-slant', path + '.slant',
        'A self-message retains its ordinary loop; the native source slant is ignored.',
        'Use a message between different participants to display a receiving-end shift.', 'warning');
    }
  };
  const walk = (events: readonly SequenceEvent[], path: string, depth: number, visualGroup = false): void => {
    if (depth > 20) {
      add('fragment-depth', path, 'Use at most 20 nested fragments.');
      return;
    }
    for (const [index, event] of events.entries()) {
      const eventPath = `${path}.${index}`;
      if (event.type === 'message') validateMessage(event, eventPath);
      if (event.type === 'destroy') {
        check(event.participant, eventPath + '.participant');
        active.delete(event.participant);
      }
      if (event.type === 'activate' || event.type === 'deactivate') {
        check(event.participant, eventPath + '.participant');
        const count = active.get(event.participant) ?? 0;
        if (event.type === 'deactivate' && !count) {
          const display = diagram.executionOrder === 'display';
          add('activation-underflow', eventPath, `No active execution for "${event.participant}".`,
            display ? 'This display-order close has no visible execution; add activate before it for an explicit span.'
              : 'Activate this participant before deactivating it,or remove the unmatched deactivate event.',
            display ? 'warning' : 'error');
        }
        active.set(event.participant, Math.max(0, count + (event.type === 'activate' ? 1 : -1)));
      }
      if (event.type === 'reference' || event.type === 'note') {
        if (event.type === 'reference' && !backend.profile.capabilities.combinedFragments)
          add('uml-version-feature', eventPath, `Interaction-use reference frames are not implemented for native UML ${diagram.umlVersion}.`);
        event.over.forEach((id, participant) => check(id, `${eventPath}.over.${participant}`));
        const distinct = new Set(event.over).size;
        if (distinct !== event.over.length)
          add('sequence-annotation-participants', `${eventPath}.over`, 'An annotation cannot repeat participants.');
        if (event.type === 'note' && event.position === 'across' && distinct !== diagram.participants.length)
          add('sequence-annotation-participants', `${eventPath}.over`, 'An across note must cover every participant.');
        if (event.type === 'note' && event.aligned) {
          // Numbering controls change view state without occupying a row.
          let previous = index - 1;
          while (events[previous]?.type === 'numbering') previous--;
          if (events[previous]?.type !== 'note')
            add('sequence-note-alignment', eventPath, 'An aligned note must immediately follow another note.');
        }
        if (event.type === 'note' && event.aligned && event.parallel) {
          add('sequence-note-alignment', `${eventPath}.parallel`, 'Choose top-aligned notes or parallel row alignment.',
            'Use aligned for matching note tops, or parallel for a shared message row.');
        }
      }
      if (event.type === 'section' && !visualGroup)
        add('sequence-section-context', eventPath, 'A visual section separator must belong directly to a group or partition.',
          'Place it inside a visual group; combined fragments use their own operands.');
      if (event.type === 'group') walk(event.events, eventPath + '.events', depth + 1, true);
      else if (event.type === 'fragment') {
        // UML 2.5.1 §17.12.3.7, CombinedFragment::opt_loop_break_neg.
        if (!backend.profile.capabilities.combinedFragments)
          add('uml-version-feature', eventPath, `Combined fragments are not implemented for native UML ${diagram.umlVersion}.`,
            'Use separate legacy scenarios. UML 2 combined fragments are not silently mapped to legacy interaction semantics.');
        if (backend.rules.singleOperandFragments.includes(event.operator) && event.operands.length !== 1 && !event.viewOnly)
          add('fragment-operands', eventPath, `${event.operator} requires exactly one operand.`);
        if (event.viewOnly) add('fragment-view-only', eventPath + '.viewOnly',
          'This frame retains visual regions without asserting a UML CombinedFragment or InteractionOperand structure.',
          'Use one semantic operand, or nested alt for formal alternatives; view-only regions remain passive during UML interchange.', 'warning');
        const isolate = diagram.executionOrder !== 'display' && fragmentLifetimeMode(event.operator) !== 'ordered';
        const entry = isolate ? new Map(active) : undefined;
        const restore = () => {
          if (!entry) return;
          active.clear();
          for (const [participant, count] of entry) active.set(participant, count);
        };
        event.operands.forEach((operand, branch) => {
          restore();
          walk(operand.events, `${eventPath}.operands.${branch}.events`, depth + 1);
        });
        restore();
        for (const participant of active.keys()) {
          if (!((lifetimes.after.get(event)?.get(participant) ?? 0) & lifetime.live)) active.delete(participant);
        }
      }
    }
  };
  walk(diagram.events, 'events', 0);
  diagnostics.push(...resolveSequenceNumbering(diagram).diagnostics);
  if (diagram.lifetimePolicy === 'display') add('sequence-lifetime-view', 'lifetimePolicy',
    'Birth and death markers describe a displayed participant axis; a valid single-instance UML lifetime is not asserted.',
    'Omit lifetimePolicy and use separate participant IDs for strict instance validation. Lifetime markers remain passive during UML interchange.', 'warning');
  diagnostics.push(...lifetimes.diagnostics);
  for (const [participant, count] of active) {
    if (count > 0) add('open-activation', 'events', `Execution on "${participant}" is still active at the end.`,
      'It will close at the diagram bottom; add deactivate for an explicit end.', 'warning');
  }
  return { ok: !diagnostics.some(item => item.severity === 'error'), diagram, diagnostics };
}

function hasGeneralizationCycle(diagram: GraphDiagram): boolean {
  // UML 2.5.1 §9.9.4.8, no_cycles_in_generalization. Remove every node
  // reachable in topological order so deep valid hierarchies use no call stack.
  const incoming = new Map<string, number>();
  const targets = new Map<string, string[]>();
  for (const { from, to, kind } of diagram.edges) {
    if (kind !== 'generalization') continue;
    if (!incoming.has(from)) incoming.set(from, 0);
    incoming.set(to, (incoming.get(to) ?? 0) + 1);
    const previous = targets.get(from);
    if (previous) previous.push(to);
    else targets.set(from, [to]);
  }

  const ready = [...incoming].filter(([, count]) => count === 0).map(([node]) => node);
  for (let index = 0; index < ready.length; index++) {
    for (const target of targets.get(ready[index]!) ?? []) {
      const count = incoming.get(target)! - 1;
      incoming.set(target, count);
      if (count === 0) ready.push(target);
    }
  }
  return ready.length < incoming.size;
}

function validateTiming(diagram: TimingDiagram, add: (code: string, path: string, message: string, hint?: string) => void): void {
  const { from, to } = timingWindow(diagram);
  if (!Number.isFinite(to) || (diagram.duration > 0 && to <= from)) {
    add('time-range', 'duration', 'The timing window must have finite endpoints; a positive duration must advance time.',
      'Use duration 0 for a snapshot, or a representable positive span.');
  }
  if (diagram.duration > 0 && !Number.isFinite(20000 / diagram.duration)) {
    add('timing-budget', 'duration', 'Time range is too small to render reliably.');
  }
  const format = diagram.timeFormat;
  if (format?.kind === 'date') {
    if (![from, to].every(at => Number.isFinite(new Date(at * 1000).getTime())))
      add('time-format', 'timeFormat', 'Date window exceeds the supported UTC calendar.');
    if (format.timeZone !== undefined) {
      try {
        calendarTimeZone(format.timeZone);
      } catch {
        add('time-format', 'timeFormat.timeZone', 'Unknown date display timezone.',
          'Use a supported IANA timezone such as UTC, America/New_York or Asia/Tokyo.');
      }
    }
    try {
      timingDatePattern(format.pattern ?? 'MM/dd');
    } catch (error) {
      add('time-format', 'timeFormat.pattern', (error as Error).message);
    }
  } else {
    if (format?.pattern !== undefined)
      add('time-format', 'timeFormat.pattern', 'Custom patterns apply to date formatting; elapsed clock formatting uses H:mm:ss.');
    if (format?.timeZone !== undefined)
      add('time-format', 'timeFormat.timeZone', 'Timezones apply to calendar captions; elapsed clocks are durations.',
        'Use kind date for timezone display, or omit timeZone for elapsed H:mm:ss.');
  }
  if (diagram.scale) {
    const steps = diagram.duration / diagram.scale.units;
    if (steps * diagram.scale.pixels > 20000)
      add('timing-budget', 'scale', 'Explicit timing scale exceeds 20000 pixels.');
    if (diagram.timeAxis !== 'manual' && diagram.timeAxis !== 'hidden' && steps > 1998)
      add('timing-budget', 'scale.units', 'The automatic time axis exceeds 2000 ticks.',
        'Increase the scale units or use a manual/hidden time axis.');
  }
  const checkTime = (at: number, path: string) => {
    if (at < from || at > to) {
      add('time-range', path, 'Coordinate lies outside the timing window.',
        `Keep this timestamp within ${from}..${to}, or extend the declared timing window.`);
    }
  };
  diagram.timeTicks?.forEach((tick, index) => checkTime(tick.at, `timeTicks.${index}.at`));
  const ids = new Set<string>();
  for (const [index, track] of diagram.tracks.entries()) {
    const path = `tracks.${index}`;
    if (ids.has(track.id)) add('duplicate-id', `${path}.id`, `Duplicate track "${track.id}".`);
    ids.add(track.id);
    const states = new Set(track.states);
    if (states.size !== track.states.length) add('duplicate-state', `${path}.states`, 'State names must be unique within a track.');
    const checkState = (state: TimingValue, field: string) => {
      if (track.mode === 'analog') {
        if (typeof state !== 'number' && !(typeof state === 'object' && state.kind === 'hidden'))
          add('signal-value', field, 'Analog values must be finite numbers or hidden.');
        if (typeof state === 'number' && track.range && (state < track.range.min || state > track.range.max))
          add('signal-value', field, 'Analog value lies outside its declared range.');
        return;
      }
      if (typeof state === 'number') {
        add('signal-value', field, 'Categorical signal states use names rather than numeric values.');
        return;
      }
      const values = timingValueStates(state);
      for (const value of values) {
        if (!states.has(value)) add('unknown-state', field, `Unknown state "${value}".`);
        if ((track.mode === 'binary' || track.mode === 'clock') && value !== 'low' && value !== 'high')
          add('signal-value', field, 'Binary and clock states are low or high.');
      }
      if (new Set(values).size !== values.length) add('duplicate-state', field, 'Ambiguous states must be distinct.');
    };
    checkState(track.initial, `${path}.initial`);
    if (track.prelude) checkState(track.prelude.state, `${path}.prelude.state`);
    if (track.mode === 'clock') {
      const clock = track.clock;
      if (!clock) add('clock-config', path + '.clock', 'Clock tracks require a period.');
      else {
        const pulse = clock.pulse ?? clock.period / 2;
        if (clock.view !== 'cycles' && pulse > clock.period)
          add('clock-config', path + '.clock.pulse', 'Clock pulse cannot exceed its period.');
        if (clock.view === 'cycles' && !Number.isFinite(to + 1 - Math.min(from, 0, clock.offset ?? 0)))
          add('clock-config', path + '.clock.offset', 'Clock cycle view requires a finite plot span.');
        if (clock.period > 0 && (clock.view === 'cycles' || (pulse > 0 && pulse < clock.period))) {
          try {
            clockCycleBounds(track, diagram.duration, from);
          } catch {
            add('clock-config', path + '.clock.offset', 'Clock phase exceeds exact cycle arithmetic.',
              'Use a representable phase offset and period, or an explicit finite clock onset.');
          }
        }
      }
      if (track.changes.length) add('clock-config', path + '.changes', 'Clock transitions are derived from its period, pulse and offset.');
      if (track.prelude) add('clock-config', path + '.prelude', 'Clock tracks derive their values and cannot have a bare-value prelude.');
    } else if (track.clock) add('signal-config', path + '.clock', 'Clock configuration applies only to clock tracks.');
    if (track.mode === 'analog') {
      const { min, max } = analogRange(track);
      const extent = max - min;
      if (min >= max) add('signal-config', path + '.range', 'Analog range minimum must be less than its maximum.');
      if (!Number.isFinite(extent)) add('signal-config', path + '.range', 'Analog range span must be finite.');
      if (track.ticks !== undefined && extent / track.ticks > 200)
        add('timing-budget', path + '.ticks', 'Analog axis exceeds 200 ticks.');
    } else if (track.range || track.ticks !== undefined || track.height !== undefined) {
      add('signal-config', path, 'Numeric range, ticks and height apply to analog tracks.');
    }
    let previous = -Infinity;
    for (const [changeIndex, change] of track.changes.entries()) {
      const field = `${path}.changes.${changeIndex}`;
      checkState(change.state, `${field}.state`);
      if (change.at <= previous) add('time-order', `${field}.at`, 'Changes must have strictly increasing times.');
      checkTime(change.at, `${field}.at`);
      previous = change.at;
    }
  }
  const checkPoint = (point: { track: string; at: number }, path: string) => {
    if (!ids.has(point.track)) add('unknown-track', `${path}.track`, `Unknown track "${point.track}".`);
    checkTime(point.at, `${path}.at`);
  };
  for (const key of ['constraints', 'messages'] as const) {
    for (const [index, event] of diagram[key].entries()) {
      for (const end of ['from', 'to'] as const) checkPoint(event[end], `${key}.${index}.${end}`);
    }
  }
  diagram.notes.forEach((note, index) => checkPoint(note, `notes.${index}`));
  for (const [index, highlight] of diagram.highlights.entries()) {
    const path = `highlights.${index}`;
    checkTime(highlight.from, path + '.from');
    checkTime(highlight.to, path + '.to');
    if (highlight.from > highlight.to) add('time-order', path + '.to', 'Highlight endpoints must be in chronological order.');
  }
}
