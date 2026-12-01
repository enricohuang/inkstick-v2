import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { classifierNotations, classifierSymbols, compileText, MemberPresentationSchema, MemberSchema, nodeNotations, parseRichText, parseText, sourceLanguage, textCapabilities, textDiagramTypes, validate } from '@inkstick/core';

const entry = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'text-capability-inventory', version: '1.0.0' });
const notations = arguments_ => client.callTool({ name: 'inkstick_notations', arguments: arguments_ });
before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [entry], stderr: 'pipe' })));
after(() => client.close());

async function assertCapabilityGuide(topic) {
  const [path, anchor] = textCapabilities[topic].reference.split('#');
  const guide = await readFile(new URL('../' + path, import.meta.url), 'utf8');
  if (!anchor) return;
  const headings = [...guide.matchAll(/^## (.+)$/gm)].map(match =>
    match[1].toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replaceAll(' ', '-'));
  assert.ok(headings.includes(anchor), `Missing ${topic} guide heading`);
}

const readExample = async name => parseText(await readFile(new URL(`../examples/${name}.ink`, import.meta.url), 'utf8'));

test('each discovered source family has a runnable source sample and existing references', async () => {
  assert.equal(textCapabilities.types, textDiagramTypes);
  assert.deepEqual(Object.keys(textCapabilities.examples), textDiagramTypes);
  for (const family of textDiagramTypes) assert.equal(parseText(textCapabilities.examples[family]).type, family);
  assert.equal(textCapabilities.styles.properties, sourceLanguage.cssProperties);
  for (const reference of [textCapabilities.reference, textCapabilities.documentSets.reference,
    textCapabilities.documentSets.structuralPages.reference, textCapabilities.pagination.reference, textCapabilities.text.reference]) {
    await access(new URL('../' + reference, import.meta.url));
  }
});

test('the public MCP notations report carries the profile-filtered compact language', async () => {
  const modern = (await notations({ umlVersion: '2.5.1' })).structuredContent.text;
  assert.deepEqual(modern.types, textCapabilities.types);
  assert.equal(modern.examples.sequence, textCapabilities.examples.sequence);
  assert.ok(modern.sequence.includes('combined fragments'));
  const legacy = (await notations({ umlVersion: '1.5' })).structuredContent.text;
  assert.ok(!legacy.sequence.includes('combined fragments'));
  assert.ok(!legacy.structural.some(topic => topic.startsWith('port ')));
  assert.deepEqual(Object.keys(legacy.examples), legacy.types);
});

test('the SDK and live MCP discover source defaults and use documented empty and diagnostic views', async () => {
  const result = (await notations({ umlVersion: '2.5.1' })).structuredContent.text;
  for (const capability of ['sourceDefaults', 'emptyPresentations', 'diagnosticViews']) {
    assert.deepEqual(result[capability], textCapabilities[capability]);
    await access(new URL('../' + result[capability].reference, import.meta.url));
  }
  assert.ok(result.sourceDefaults.cli.includes('-I/--include FILE_OR_STAR_PATTERN'));
  const empty = compileText('@startuml\nskinparam backgroundColor #edf5ff\n@enduml');
  assert.ok(empty.ok);
  assert.equal(empty.input.emptyView, true);
  assert.equal(empty.sourceMap.emptyView.line, 2);
  assert.equal(compileText('@startuml\n\n@enduml').ok, false);
  const live = compileText('testdot');
  assert.ok(live.ok);
  assert.deepEqual(live.input.diagnosticView, { kind: result.diagnosticViews.kind });
  assert.equal(live.input.emptyView, true);
  assert.equal(compileText('testdot invalid').ok, false);
});

test('boundary anchor discovery remains available in legacy and modern profiles', async () => {
  const descriptor = textCapabilities.boundaryPorts;
  await access(new URL('../' + descriptor.reference, import.meta.url));
  const source = await readFile(new URL('../examples/boundary-intake-review.ink', import.meta.url), 'utf8');
  for (const umlVersion of ['1.4', '1.5', '2.5.1']) {
    const { text } = (await notations({ umlVersion })).structuredContent;
    assert.deepEqual(text.boundaryPorts, descriptor);
    assert.ok(text.structural.includes('visual boundary anchors and routes'));
    assert.equal(text.structural.includes('port declarations and owned connector ends'), umlVersion === '2.5.1');
    const model = parseText(source.replace('@startuml', `@startuml\numl ${umlVersion}`));
    assert.equal(model.umlVersion, umlVersion);
    const owner = model.nodes.find(node => node.id === 'ReviewArea');
    assert.ok(descriptor.owners.includes(owner.descriptionShape));
    assert.equal(owner.ports[0].notation, 'boundary');
    assert.equal(model.edges[0].kind, 'view-connection');
  }
});

test('member presentation discovery connects the SDK schema and live MCP graph controls', async () => {
  const descriptor = textCapabilities.memberPresentation;
  await access(new URL('../' + descriptor.reference, import.meta.url));
  assert.ok(descriptor.fields.every(field => Object.hasOwn(MemberPresentationSchema.shape, field)));
  const { text, graph } = (await notations({ umlVersion: '2.5.1' })).structuredContent;
  assert.deepEqual(text.memberPresentation, descriptor);
  assert.deepEqual(graph.memberPresentation, descriptor);
  assert.deepEqual(new Set(graph.memberFields), new Set(Object.keys(MemberSchema.options[1].shape)));
  const source = await readFile(new URL('../examples/compact-member-kind-overrides.ink', import.meta.url), 'utf8');
  const model = parseText(source);
  assert.ok(model.nodes[0].attributes[0].filterAsField);
  assert.ok(!model.nodes[0].operations.length);
});

test('anonymous Class interface discovery reports runnable stems in SDK and live MCP', async () => {
  const descriptor = textCapabilities.anonymousInterfaces;
  await access(new URL('../' + descriptor.reference, import.meta.url));
  assert.deepEqual(descriptor.fields, ['interfaceNotation', 'labelPresentation']);
  for (const umlVersion of ['1.4', '2.5.1']) {
    const { text, graph } = (await notations({ umlVersion })).structuredContent;
    assert.deepEqual(text.anonymousInterfaces, descriptor);
    assert.deepEqual(graph.anonymousInterfaces, descriptor);
    assert.match(graph.interfaceNotation, /measured lollipop/);
    for (const stem of descriptor.source) {
      const model = parseText(`uml ${umlVersion}\nclass Owner\n${stem} : +read`);
      assert.equal(model.nodes.find(node => node.kind === 'interface').interfaceNotation, 'circle');
      assert.equal(model.edges[0].kind, 'realization');
      assert.deepEqual(model.edges[0].labelPresentation, { visibility: 'public' });
    }
  }
});

test('classifier view descriptors match the SDK vocabulary and live MCP graph discovery', async () => {
  const topics = {
    classifierNotations: 'classifierNotation', classifierSymbols: 'classifierSymbol', classifierVisibility: 'classifierVisibility',
    genericViews: 'genericViews', classifierSizing: 'classifierSizing',
  };
  assert.equal(textCapabilities.classifierNotations.values, classifierNotations);
  assert.equal(textCapabilities.classifierSymbols.values, classifierSymbols);
  assert.equal(textCapabilities.classifierSymbols.styleNotations, nodeNotations);
  for (const capability of Object.keys(topics)) {
    const { reference, evidence } = textCapabilities[capability];
    await access(new URL('../' + reference, import.meta.url));
    if (evidence) await access(new URL('../' + evidence, import.meta.url));
  }
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { graph, text } = (await notations({ umlVersion })).structuredContent;
    for (const [source, canonical] of Object.entries(topics)) {
      assert.deepEqual(text[source], textCapabilities[source]);
      assert.deepEqual(graph[canonical], textCapabilities[source]);
    }
  }
  for (const [index, prefix] of textCapabilities.classifierVisibility.prefixes.entries()) {
    const model = parseText(`${prefix}class Parcel`);
    assert.equal(model.nodes[0].visibility, textCapabilities.classifierVisibility.values[index]);
  }
  const model = parseText('skinparam genericDisplay old\nskinparam minClassWidth 205\nclass Parcel<T>\nprotocol Recorder\ncircle Reader\ndiamond Exchange');
  assert.equal(model.templateDisplay, 'inline');
  assert.deepEqual(model.nodes[0].templateParameters, ['T']);
  assert.ok(model.styleRules.some(rule => rule.selector.target === 'node' && rule.style.minimumWidth === 205));
  assert.equal(model.nodes[1].classifierNotation, 'protocol');
  assert.equal(model.nodes[1].kind, 'interface');
  assert.deepEqual(model.nodes.slice(2).map(node => node.classifierSymbol), classifierSymbols);
});

test('member glyph, reception and end caption capabilities reach both live discovery surfaces', async () => {
  const graphTopics = ['memberLinks', 'mandatoryMembers', 'visibilityIcons', 'relationshipEndLabels'];
  for (const topic of [...graphTopics, 'associationQualifiers']) {
    const { reference, evidence } = textCapabilities[topic];
    await access(new URL('../' + reference, import.meta.url));
    if (evidence) await access(new URL('../' + evidence, import.meta.url));
  }
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { text, graph, associationQualifiers } = (await notations({ umlVersion })).structuredContent;
    for (const topic of graphTopics) {
      assert.deepEqual(text[topic], textCapabilities[topic]);
      assert.deepEqual(graph[topic], textCapabilities[topic]);
    }
    assert.deepEqual(text.associationQualifiers, textCapabilities.associationQualifiers);
    assert.deepEqual(associationQualifiers, textCapabilities.associationQualifiers);
  }
  const example = async name => parseText(await readFile(new URL('../examples/' + name, import.meta.url), 'utf8'));
  const members = await example('source-member-links.ink');
  assert.deepEqual(textCapabilities.memberLinks.fields.map(field => members.edges[0][field]), ['id', 'orderId']);
  assert.ok(textCapabilities.mandatoryMembers.fields.every(field => Object.hasOwn(MemberPresentationSchema.shape, field)));
  const mandatory = await example('mandatory-member-source.ink');
  assert.ok(mandatory.nodes[0].attributes.some(row => row.mandatory));
  const ends = await example('relationship-paired-ends.ink');
  const paired = ends.edges.find(edge => edge.sourceEndLabels && edge.targetEndLabels);
  assert.ok(paired);
  for (const field of textCapabilities.relationshipEndLabels.fields)
    assert.deepEqual(Object.keys(paired[field]).sort(), [...textCapabilities.relationshipEndLabels.parts].sort());
  const qualified = await example('association-qualifiers.ink');
  assert.deepEqual([qualified.edges[0].sourceQualifierLabel, qualified.edges[0].targetQualifierLabel],
    ['bay: BayCode', 'dispatch window']);
});

test('font size and consumer discovery matches the schema, inline reader and examples', async () => {
  const { fontSizes, fontConsumers } = textCapabilities;
  assert.deepEqual(fontConsumers.properties, ['Color', 'Name', 'Size', 'Style']);
  assert.deepEqual(fontConsumers.workflowScope, ['lane', 'partition']);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const field of ['fontSizes', 'fontConsumers']) {
      assert.deepEqual(structuredContent[field], textCapabilities[field]);
      assert.deepEqual(structuredContent.text[field], textCapabilities[field]);
    }
  }
  for (const topic of [fontSizes, fontConsumers]) await access(new URL('../' + topic.reference, import.meta.url));
  for (const [size, accepted] of [[0, true], [23.5, true], [2147483647, true], [2147483648, false]]) {
    assert.equal(validate({ type: 'class', nodes: [{ id: 'Parcel', kind: 'class', style: { text: { size } } }] }).ok, accepted);
  }
  assert.equal(parseRichText('<size:23>Parcel</size>').runs[0].style.size, 23);
  assert.equal(parseRichText('<size:23.5>Parcel</size>').runs[0].text, '<size:23.5>Parcel</size>');
  for (const [name, target] of [
    ['workflow-boundary-fonts.ink', 'node-header'], ['source-activity-diamond-font.ink', 'node-header'],
    ['object-caption-fonts.ink', 'node-member'], ['source-sequence-stereotype-fonts.ink', 'participant-stereotype'],
  ]) {
    const source = await readFile(new URL('../examples/' + name, import.meta.url), 'utf8');
    const diagram = parseText(source);
    assert.ok(diagram.styleRules.some(rule => rule.selector.target === target && rule.style.text));
  }
});

test('namespace descriptors resolve through SDK, MCP and the documented source paths', async () => {
  const topics = ['structuralNames', 'structuralDeclarationAliases', 'quotedNames', 'absoluteNames',
    'namespaceSeparators', 'packageNames', 'containmentScopes', 'graphNoteOwners'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    assert.deepEqual(structuredContent.structuralDeclarationAliases, textCapabilities.structuralDeclarationAliases);
    assert.deepEqual(structuredContent.graph.structuralNames, textCapabilities.structuralNames);
  }
  const relative = await readExample('source-qualified-namespace-references');
  const qualified = await readExample('source-configured-namespace-separators');
  const compact = await readExample('source-namespace-compaction-pragma');
  const anchor = await readExample('qualified-boundary-anchors');
  const field = textCapabilities.structuralNames.field;
  const ends = model => [model.edges[0].from, model.edges[0].to].map(id => model.nodes.find(node => node.id === id)[field]);
  assert.deepEqual(ends(relative), [['Receiving', 'Queue'], ['Dispatch', 'Queue']]);
  assert.deepEqual(ends(qualified), [['Harbor', 'Intake', 'Manifest'], ['Harbor', 'Dispatch']]);
  assert.equal(compact.namespaceDisplaySeparator, '/');
  assert.deepEqual(ends(compact), [['Harbor', 'Receiving', 'Manifest'], ['Harbor', 'Receiving', 'Gate']]);
  assert.equal(anchor.edges[0].to, 'Station.drop');
  assert.equal(anchor.nodes.find(node => node.kind === 'note').attachment.of, 'Station.drop');
});

test('Description discovery describes the declared stencils, mixed views and caption semantics', async () => {
  const top = ['descriptionDeclarations', 'relationshipKeywordCaptions'];
  const graphTopics = ['descriptionShapes', 'descriptionBlocks', 'actorStyles', 'viewConnections'];
  const topics = [...top, ...graphTopics, 'descriptionReaders', 'mixedViews'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  const { descriptionShapes, viewConnections } = textCapabilities;
  assert.deepEqual(new Set(descriptionShapes.values), new Set(Object.keys(descriptionShapes.definitions)));
  assert.equal(descriptionShapes.definitions.rectangle.nestable, true);
  assert.equal(descriptionShapes.definitions.interface.kind, 'provided-interface');
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    for (const topic of top) assert.deepEqual(structuredContent[topic], textCapabilities[topic]);
    for (const topic of graphTopics) assert.deepEqual(structuredContent.graph[topic], textCapabilities[topic]);
  }
  const business = await readExample('business-description-source');
  const mix = await readExample('source-mixed-structural-view');
  const deployment = await readExample('source-description-stereotypes');
  const actors = await readExample('source-use-case-actor-silhouette');
  assert.equal(business.nodes[0].descriptionShape, 'actor-business');
  assert.deepEqual([business.edges[0].kind, business.edges[0].label, business.edges[0].showKindLabel], ['include', 'include', false]);
  assert.equal(mix[textCapabilities.mixedViews.field], true);
  assert.ok(mix.edges.some(edge => edge.kind === viewConnections.kind));
  assert.ok(viewConnections.families.includes(deployment.type));
  assert.ok(deployment.nodes.every(node => descriptionShapes.values.includes(node.descriptionShape)));
  assert.ok(actors.styleRules.some(rule => textCapabilities.actorStyles.values.includes(rule.style.actorStyle)));
});

test('layout discovery matches the active providers and canonical geometry controls', async () => {
  const optionTopics = { engines: 'layoutEngines', aspectRatio: 'graphAspectRatio', routing: 'graphRouting',
    inheritanceGrouping: 'inheritanceGrouping', interfaceLabelSpace: 'interfaceLabelSpace' };
  const topics = [...Object.values(optionTopics), 'graphSpacing', 'externalGraphviz', 'smetana', 'edgeRanking',
    'graphArrowLayout', 'layoutGroups', 'layoutTrace'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    const { graph, externalGraphviz, exportOptions } = structuredContent;
    assert.deepEqual(externalGraphviz, textCapabilities.externalGraphviz);
    assert.deepEqual(exportOptions.layoutTrace, textCapabilities.layoutTrace);
    assert.deepEqual(graph.edgeRanking, textCapabilities.edgeRanking);
    assert.deepEqual(graph.layoutGroups, textCapabilities.layoutGroups);
    assert.deepEqual(graph.layoutOptions.numericFields, textCapabilities.graphSpacing.fields);
    for (const [field, topic] of Object.entries(optionTopics)) assert.deepEqual(graph.layoutOptions[field], textCapabilities[topic]);
  }
  const engine = await readExample('source-layout-engine');
  const aspect = await readExample('source-graph-aspect');
  const trace = await readExample('source-layout-trace');
  const groups = await readExample('source-layout-groups');
  const ranks = await readExample('source-graph-rank-constraints');
  assert.deepEqual([engine.layoutOptions.engine, engine.layoutOptions.rankSpacing], ['graphviz', 76]);
  assert.equal(aspect.layoutOptions.aspectRatio, 2);
  assert.equal(trace.exportOptions.layoutTrace, true);
  assert.ok(groups.layoutGroups.some(group => group.members.includes('Cache')));
  assert.equal(ranks.edges.find(edge => edge.label === 'request revision').rankConstraint, false);
});

test('document export discovery describes physical sizing, framing, SVG and color controls', async () => {
  const top = ['mainframes', 'pageBorders', 'responsiveColors', 'colorModes'];
  const guides = [...top, 'sourceNotices', 'exportSizing', 'svgExport', 'textWidthSamples', 'pdfText', 'htmlExport', 'colorSchemes'];
  for (const topic of guides) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of [...guides, 'backgrounds']) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    for (const topic of top) assert.deepEqual(structuredContent[topic], textCapabilities[topic]);
    assert.deepEqual(structuredContent.exportOptions.fields, textCapabilities.exportSizing.fields);
    assert.deepEqual(structuredContent.exportOptions.scaleFields, textCapabilities.exportSizing.scaleFields);
    assert.deepEqual(structuredContent.exports.html.families, textCapabilities.htmlExport.families);
  }
  const sizing = await readExample('export-sizing');
  const frame = await readExample('document-mainframe');
  const border = await readExample('page-border');
  const svg = await readExample('svg-accessibility');
  const gray = await readExample('source-color-mode');
  assert.equal(sizing.exportOptions.dpi, 144);
  assert.deepEqual(sizing.exportOptions.scale, { width: 380, height: 240, maxFactor: 1 });
  assert.match(frame.mainframe.label, /Receiving model/);
  assert.equal(border.pageStyle.border.width, 4.5);
  assert.equal(svg.exportOptions.svg.title, 'Dispatch desk and receipt');
  assert.ok(textCapabilities.colorModes.values.includes(gray.colorMode));
  const responsive = JSON.parse(await readFile(new URL('../examples/responsive-colors.json', import.meta.url), 'utf8'));
  const validated = validate(responsive);
  assert.ok(validated.ok, JSON.stringify(validated.diagnostics));
  assert.equal(validated.diagram.exportOptions.svg.responsiveColorScheme, true);
});

test('structural link discovery describes port ownership, relation views and canonical captions', async () => {
  const graphTopics = ['structuralEnds', 'relationshipLabels', 'namedNoteConnections', 'realizations',
    'clauseClients', 'clauseSuppliers', 'mixedClauses', 'portIdentities', 'portCaptions', 'portMetadata'];
  const topics = [...graphTopics, 'portAngleGroups', 'objectLinks', 'relationshipVisibility',
    'relationshipCaptions', 'linkStyleClasses'];
  for (const topic of topics) if (textCapabilities[topic].reference) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    for (const topic of graphTopics) assert.deepEqual(structuredContent.graph[topic], textCapabilities[topic]);
    assert.deepEqual(structuredContent.relationshipCaptions, textCapabilities.relationshipCaptions);
  }
  const ports = await readExample('port-metadata');
  const reading = await readExample('relationship-reading');
  const classes = await readExample('graph-relationship-classes');
  const clauses = await readExample('source-classifier-clauses');
  const notes = await readExample('source-relationship-notes');
  assert.equal(ports.edges[0].to, 'Classifier.intake');
  assert.deepEqual(ports.nodes[0].ports.map(port => port.label), ['Incoming parcel', 'Dispatch notice']);
  assert.deepEqual(reading.edges.map(edge => [edge.from, edge.to, edge.labelDirection]),
    [['Reader', 'Loan', 'target'], ['Copy', 'Loan', 'target']]);
  assert.deepEqual(classes.edges[0].styleClasses, ['priority', 'retention']);
  assert.ok(clauses.edges.some(edge => edge.kind === 'realization' && edge.realizationType === 'interface'));
  assert.ok(notes.nodes.some(node => node.kind === 'note' && node.attachment.edge));
});

test('Sequence view discovery matches the public policies and profile-gated frame fields', async () => {
  const top = ['sequenceExecutions', 'sequenceFragmentViews', 'sequenceLifetimeViews', 'selfLoops'];
  const topics = [...top, 'sequenceNoteClearance', 'sequenceCreationEnclosures', 'sequenceFramePlacement',
    'sequenceFrameAlignment', 'sequenceFramePaints', 'sequenceLifelinePaints', 'sequenceBoxes', 'sequencePages',
    'frameForegrounds', 'groupLabels', 'participantBoxSpacing', 'participantUnderlines'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    for (const topic of top) assert.deepEqual(structuredContent[topic], textCapabilities[topic]);
    assert.deepEqual(structuredContent.sequence.paints, textCapabilities.sequenceLifelinePaints);
    assert.deepEqual(structuredContent.sequence.framePlacement, textCapabilities.sequenceFramePlacement);
    assert.deepEqual(structuredContent.sequence.pagination, textCapabilities.sequencePages);
    assert.equal('fragmentFields' in structuredContent.sequence, umlVersion === '2.5.1');
    if (umlVersion === '2.5.1') {
      assert.deepEqual(structuredContent.sequence.referenceFields, ['over', 'label', 'link', 'style', 'headerStyle', 'labelTextStyle']);
      assert.deepEqual(structuredContent.sequence.operandFields, ['guard', 'style', 'events']);
    }
  }
  const execution = await readExample('sequence-execution-source');
  const frames = await readExample('sequence-parallel-frame-source');
  const boxes = await readExample('sequence-box-source');
  const pages = await readExample('sequence-page-templates');
  assert.equal(execution.events.filter(event => event.type === 'activate').length, 2);
  assert.ok(frames.events.some(event => event.type === 'group' && event.parallel));
  assert.deepEqual(boxes.boxes.map(box => box.participants), [['Desk', 'Locker'], ['Locker']]);
  assert.equal(pages.events.filter(event => event.type === textCapabilities.sequencePages.event).length, 2);
});

test('Sequence message discovery matches compact examples and live MCP numbering and arrow controls', async () => {
  const top = ['implicitEndpoints', 'messageLabelSpan', 'sequenceCommandCase'];
  const sequenceTopics = { numberingLocale: 'sequenceNumberLocales', numberFormats: 'sequenceNumberFormats',
    arrows: 'sequenceArrows', captionPlacement: 'messageCaptionPlacement',
    messagePlacement: 'sequenceMessagePlacement', notationStyles: 'notationStyles' };
  const topics = [...top, ...Object.values(sequenceTopics), 'sequenceDeclarations', 'stereotypeDisplay',
    'sequenceNames', 'messageStyleClasses'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    for (const topic of top) assert.deepEqual(structuredContent[topic], textCapabilities[topic]);
    for (const [field, topic] of Object.entries(sequenceTopics))
      assert.deepEqual(structuredContent.sequence[field], textCapabilities[topic]);
    assert.deepEqual(structuredContent.sequence.numberingFormatFields, ['locale', 'currency']);
    assert.deepEqual(structuredContent.graph.notationStyles, textCapabilities.notationStyles);
  }
  const shifted = await readExample('sequence-response-captions');
  const spans = await readExample('sequence-caption-spans-source');
  const names = await readExample('sequence-display-names-source');
  const formats = await readExample('sequence-numbering-territory');
  assert.deepEqual(shifted.events.map(event => event.labelPosition), [undefined, 'below', undefined]);
  assert.equal(spans.messageLabelSpan, 'diagram');
  assert.equal(names.participants[0].label, 'Dispatch counter');
  assert.ok(formats.events.some(event => event.type === 'numbering'));
  for (const source of textCapabilities.messageStyleClasses.source) {
    const diagram = parseText('participant Desk\nparticipant Review\n' + source);
    assert.deepEqual(diagram.events[0].styleClasses, ['priority']);
  }
});

test('workflow discovery covers branch, action, note and scope views in the SDK and live MCP', async () => {
  const top = ['activityContainers', 'activityCommandCase'];
  const graphTopics = { conditionalChains: 'activityConditionals', flowAnchors: 'activityAnchors', conditionViews: 'conditionViews' };
  const topics = [...top, ...Object.values(graphTopics), 'activityNoteHeads', 'activityControlBodies', 'activityInlineCaptions',
    'activityLists', 'activityBranchLabels', 'activitySymbols', 'activityRepeatCaptions', 'activityAnnotations', 'swimlaneFrames', 'swimlaneSizing'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    for (const topic of top) assert.deepEqual(structuredContent[topic], textCapabilities[topic]);
    for (const [field, topic] of Object.entries(graphTopics)) assert.deepEqual(structuredContent.graph[field], textCapabilities[topic]);
    assert.deepEqual(structuredContent.graph.layoutOptions.swimlaneFrames, textCapabilities.swimlaneFrames);
    assert.deepEqual(structuredContent.graph.layoutOptions.swimlaneSizing, textCapabilities.swimlaneSizing);
  }
  const chains = await readExample('source-workflow-conditional-chains');
  const shapes = await readExample('source-workflow-action-shapes');
  const notes = await readExample('source-colored-workflow-notes');
  const lanes = await readExample('source-arranged-workflow-lanes');
  const width = await readExample('source-swimlane-width');
  assert.equal(chains.nodes.filter(node => node.kind === 'decision').length, 2);
  assert.ok(chains.edges.some(edge => edge.guard === 'manual review'));
  assert.ok(shapes.nodes.some(node => node.activityShape === 'procedure'));
  assert.ok(shapes.nodes.some(node => node.actionType === 'send-signal'));
  assert.equal(notes.nodes.filter(node => node.kind === 'note').length, 2);
  assert.ok(lanes.nodes.some(node => node.kind === 'swimlane' && node.parent));
  assert.equal(width.layoutOptions.swimlaneWidth, 'same');
});

test('compact reader discovery describes eligible statement, operand and legacy workflow forms', async () => {
  const top = ['statementReaders', 'declarationOperands'];
  const graphTopics = { keywordCase: 'structuralKeywordCase', sourceViews: 'sourceViews', colonStatements: 'colonStatements' };
  const topics = [...top, ...Object.values(graphTopics), 'activityArrowReaders', 'readerFallback', 'legacyActivity', 'legacyActivityNames',
    'containerFactories', 'structuralIdentities', 'inferredNames', 'directionReaders', 'unheadedRelationships', 'compactDotRelationships'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    for (const topic of top) assert.deepEqual(structuredContent[topic], textCapabilities[topic]);
    for (const [field, topic] of Object.entries(graphTopics)) assert.deepEqual(structuredContent.graph[field], textCapabilities[topic]);
  }
  const legacy = await readExample('source-legacy-workflow');
  const aliases = await readExample('source-legacy-endpoint-names');
  const dots = await readExample('source-compact-dotted-relationships');
  const hyphens = await readExample('source-leading-dash-names');
  const views = await readExample('graph-element-source');
  assert.equal(legacy.type, 'activity');
  assert.ok(legacy.edges.every(edge => edge.kind === 'control-flow'));
  assert.ok(aliases.nodes.some(node => node.qualifiedName?.join('/') === 'records.archive'));
  assert.deepEqual(dots.edges.map(edge => edge.kind), ['association', 'association']);
  assert.ok(hyphens.nodes.some(node => node.qualifiedName?.join('/') === '-Intake/Dock'));
  assert.equal(views.viewRules.length, 2);
});

test('State and Timing capability discovery reflects ownership, calendar and annotation models', async () => {
  const topics = ['stateFrames', 'stateDataPanels', 'stateTypography', 'stateDescriptions', 'statePaths', 'stateSymbols',
    'stateDeclarationCase', 'orthogonalHistory', 'transitionLabelNodes', 'scxmlExport', 'timingCalendars', 'timingCommandCase',
    'timingSourceNames', 'timingAnnotationPaints', 'timingIntervalPaints', 'timingAmbiguity'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    assert.deepEqual(structuredContent.graph.statePaths, textCapabilities.statePaths);
    assert.deepEqual(structuredContent.graph.stateDescriptions, textCapabilities.stateDescriptions);
    assert.deepEqual(structuredContent.exports.scxml.profiles, textCapabilities.scxmlExport.profiles);
  }
  const frame = await readExample('state-frame-source');
  const history = await readExample('source-orthogonal-state-history');
  const label = await readExample('state-default-font-size');
  const category = await readExample('timing-categorical');
  const calendar = await readExample('timing-calendar');
  const notes = await readExample('timing-note-source-classes');
  assert.equal(frame.nodes[0].descriptionShape, 'frame');
  assert.deepEqual(history.edges.filter(edge => edge.targetHistory).map(edge => [edge.to, edge.targetHistory]),
    [['Preparing', 'deep'], ['Preparing', 'shallow']]);
  assert.ok(label.edges.every(edge => edge.labelPlacement === 'node'));
  assert.equal(category.tracks[0].changes[0].state, 'Paused');
  assert.equal(calendar.tracks[0].changes[0].at, 1709164800);
  assert.deepEqual(notes.notes[0].styleClasses, ['review']);
});

test('paint discovery describes measured fills, gradients, caption routing and role selection', async () => {
  const graphTopics = ['arrowheads', 'compactSymbolPaints', 'nodePaint', 'strokeGradients', 'strokeWidths'];
  const topics = [...graphTopics, 'captionPlacement', 'interfaceFills', 'foregroundValues', 'shadows', 'compactPaints',
    'familyScopes', 'cssScopes', 'parallelArrows', 'conditionalHeadDefaults'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    for (const topic of graphTopics) assert.deepEqual(structuredContent.graph[topic], textCapabilities[topic]);
    assert.deepEqual(structuredContent.captionPlacement, textCapabilities.captionPlacement);
    assert.deepEqual(structuredContent.graph.interfaces.fills, textCapabilities.interfaceFills);
  }
  const source = await readExample('media-graph-heads');
  const model = async name => {
    const validated = validate(JSON.parse(await readFile(new URL(`../examples/${name}.json`, import.meta.url), 'utf8')));
    assert.ok(validated.ok, JSON.stringify(validated.diagnostics));
    return validated.diagram;
  };
  const interfaces = await model('compact-interface-fills');
  const arrows = await model('graph-parallel-arrows');
  assert.ok(source.styleRules.some(rule => rule.colorScheme === 'dark' && rule.style.headColor));
  assert.ok(interfaces.edges.some(edge => edge.interfaces?.fills?.middle?.background));
  assert.deepEqual(arrows.edges.map(edge => edge.style.parallel.gap), [6, 8]);
});

test('caption discovery matches source spans, selected markers and captured font budgets', async () => {
  const top = ['displayLinks', 'spacing', 'registeredFonts'];
  const topics = [...top, 'stereotypeLabels', 'stereotypeGroups', 'circledCharacters', 'comments', 'displayControls',
    'alignment', 'wrapping', 'hyperlinkTargets'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    for (const topic of top) assert.deepEqual(structuredContent[topic], textCapabilities[topic]);
  }
  const wrapped = await readExample('document-wrap-source');
  const padded = await readExample('legacy-padding-notices');
  const linked = await readExample('linked-document-title');
  const participants = await readExample('sequence-participant-stereotypes-source');
  assert.ok(wrapped.styleRules.some(rule => rule.style.text?.wrapWidth));
  assert.equal(padded.notices.length, 1);
  assert.match(linked.title, /\[\[https:/);
  assert.deepEqual(participants.participants[0].stereotypes, ['sender']);
  assert.deepEqual(textCapabilities.registeredFonts.limits, {
    faceBytes: 16000000, totalBytes: 64000000, families: 64, facesPerFamily: 18,
  });
});

test('data and Package discovery matches panel limits, row handles and stencil vocabulary', async () => {
  const topics = ['inlineJson', 'objectMaps', 'packageStyles', 'visibilitySourceReaders'];
  for (const topic of topics) await assertCapabilityGuide(topic);
  for (const umlVersion of ['1.5', '2.5.1']) {
    const { structuredContent } = await notations({ umlVersion });
    for (const topic of topics) assert.deepEqual(structuredContent.text[topic], textCapabilities[topic]);
    assert.deepEqual(structuredContent.graph.inlineJson, textCapabilities.inlineJson);
    assert.deepEqual(structuredContent.graph.packageStyles, textCapabilities.packageStyles);
  }
  const panel = await readExample('class-json-source');
  const map = await readExample('object-map-source');
  const packages = await readExample('source-package-frame-suppression');
  const views = await readExample('graph-element-source');
  assert.ok(panel.nodes.some(node => node.objectNotation === 'json' && node.jsonData.type === 'object'));
  assert.ok(map.nodes.some(node => node.objectNotation === textCapabilities.objectMaps.value && node.mapEntries.length));
  assert.ok(packages.nodes.some(node => node.kind === 'package'));
  assert.equal(views.viewRules.length, 2);
  assert.deepEqual(textCapabilities.inlineJson.limits, { nesting: 40, values: 25000, stringUnits: 8000 });
});
