import { mcpLayoutTraces } from './mcp-layout-traces.js';
import { graphModelDiscovery, sequenceModelDiscovery } from './mcp-model-discovery.js';
import { richTextDiscovery, timingDiscovery } from './mcp-source-discovery.js';
import { graphvizProcessOptions, type GraphvizProcessOptions } from './render/graphviz-process.js';
import type { SmetanaOptions } from './render/smetana-runtime.js';
import { getNativeProfileCapabilities } from './semantic/profile-capabilities.js';
import { getNativeUmlAuthoringCapabilities } from './semantic/native-authoring.js';
import { registerNativeAuthoringTool } from './semantic/native-authoring-tool.js';
import { createHash } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { diagramJsonSchema } from './schema-discovery.js';
import {
  defaultUmlVersion, DiagramError, DiagramSchema, diagramTypes,
  getNativeActivityViewCapabilities, getNativeClassViewCapabilities, getNativeSequenceViewCapabilities, getNativeStateViewCapabilities, getNativeStaticValidationCapabilities, getNativeStructuralUmlDiCapabilities, getNativeTimingViewCapabilities,
  implementedMetamodelReleases, implementedStructuralSemanticReleases, maxTextLength, nodeKinds, notation, relationKinds, render, rendererNames,
  getUmlBackend, supportedUmlVersions, umlProfiles, validate, validateDocumentSet, isDocumentSetInput, DocumentSetSchema, type Diagnostic, type SourceLog,
} from './index.js';
import { diagramThemeNames, type Member } from './model.js';
import { hasAutomaticVisualPages } from './render/document-exports.js';
import { visualArtifactBytes, visualAssetResources } from './mcp-visual-assets.js';
import { maxMcpVisualBytes, renderMcpDocumentSet } from './mcp-document-exports.js';
import { exportXmi, xmiDialects, structuralXmiFamilies } from './export/xmi.js';
import { exportScxml, scxmlProfiles } from './export/scxml.js';
import { drawingExportOptions, encodeSvgExport, exportExtension, exportFormats, isPrintExportFormat, isTextExportFormat } from './render/export-format.js';
import {
  prepareSemanticXmiExportArtifacts, prepareSemanticXmiImportArtifacts, semanticXmiProfiles,
  type SemanticXmiExportArtifacts, type SemanticXmiImportArtifacts,
} from './semantic/semantic-xmi-artifacts.js';
import { nativeXmiIdentityOptionsSchema, getNativeXmiIdentityCapabilities } from './semantic/xmi-identities.js';
import { nativeXmiCapabilities, nativeXmiProfile, nativeXmiProfileInfos } from './semantic/xmi-types.js';
import { umlDiagramXmiProfile } from './semantic/diagram-xmi-options.js';
import { umlDiagramXmiCapabilities, umlDiagramXmiProfileCapabilities } from './semantic/diagram-xmi-types.js';
import { getEclipseUml2XmiCapabilities } from './semantic/eclipse-uml2-xmi.js';
import { uml22SourceCatalogProfile } from './semantic/native22-catalog.js';
import { registerNativeInspectionTool } from './semantic/native-inspection-tool.js';
import { registerNativeViewRenderTool } from './semantic/native-view-render-tool.js';
import { SemanticDataError } from './semantic/resources.js';

import { ImageMetadataError, imageMetadataDiagnostic, maxMetadataBytes } from './image-errors.js';
import { decodePlantUmlSource, encodePlantUmlSource, plantUmlSourceEncodings } from './source-codecs.js';

import { extractDiagramMetadata } from './image-metadata.js';
import { pngSignature } from './png-chunks.js';

import { includeBehaviors, preprocessingCapabilities } from './preprocess/index.js';
import { configurationLimits } from './preprocess/configurations.js';
import { CatalogError, catalogLimits, createMemorySourceCatalog } from './preprocess/catalog.js';
import { packageVersion } from './package-version.js';
import { createMemoryIncludeResolver, maxMemoryModuleCharacters, maxMemoryModules } from './preprocess/memory.js';
import { ArchiveError, archiveLimits } from './archive.js';
import { createMemoryLibraryResolver, maxLibraries, maxLibraryBytes, type LibraryResolver } from './preprocess/library-resolvers.js';
import { validateAutomaticText } from './text-auto.js';
import { sourceLogContent } from './mcp-source-logs.js';
import { usesPreprocessor } from './text-preprocessing.js';

import { checkImageFreshness } from './source-freshness.js';
import { planFreshExports } from './freshness-plan.js';
import { textExportFormats } from './render/text-export.js';
import { braillePngOption, pngPresentations } from './render/png-presentation.js';
import { interactionFragmentTopics, textCapabilities } from './text-capabilities.js';
import { FontsSchema } from './fonts.js';
import { ImagesSchema } from './images.js';

const maxEncodedArchiveBytes = Math.ceil(archiveLimits.bytes / 3) * 4;
const paddedBase64 = /^[A-Za-z0-9+/]*={0,2}$/;
const catalogName = z.string().min(1).max(catalogLimits.nameCharacters);
const catalogModule = z.string().max(catalogLimits.moduleCharacters);
const catalogModules = z.record(catalogName, catalogModule);
const catalogInput = z.strictObject({
  themes: z.record(catalogName, z.union([
    catalogModule,
    z.strictObject({ source: catalogModule, modules: catalogModules.optional() }),
  ])).optional(),
  themeModules: catalogModules.optional(),
  standardLibraries: z.record(catalogName, z.strictObject({
    modules: catalogModules,
    version: z.string().max(catalogLimits.nameCharacters).optional(),
    source: z.string().max(catalogLimits.nameCharacters).optional(),
  })).optional(),
});
const preprocessingInput = z.strictObject({
  sourceName: z.string().min(1).max(8000).optional(),
  modules: z.record(z.string().min(1).max(8000), z.string().max(maxTextLength)).optional(),
  catalog: catalogInput.optional(),
  archives: z.record(z.string().min(1).max(archiveLimits.nameCharacters), z.string().max(maxEncodedArchiveBytes)).optional(),
  fonts: FontsSchema.optional(),
  images: ImagesSchema.optional(),
  includeBehavior: z.enum(includeBehaviors).optional(),
  implicitSkin: z.boolean().optional(),
  variables: z.record(z.string().min(1).max(8000), z.json()).optional(),
  configurations: z.array(z.strictObject({
    id: z.string().min(1).max(configurationLimits.nameCharacters),
    source: z.string().max(configurationLimits.fragmentCharacters),
  })).max(configurationLimits.fragments).optional(),
  runtime: z.strictObject({
    now: z.number().int().min(-8_640_000_000_000_000).max(8_640_000_000_000_000).optional(),
    seed: z.number().int().min(1).max(2_147_483_647).optional(),
    locale: z.string().max(256).optional(), timeZone: z.string().max(256).optional(),
    environment: z.record(z.string().min(1).max(8000), z.string().max(maxTextLength)).optional(),
    version: z.string().max(8000).optional(),
  }).optional(),
});
type McpPreprocessing = z.infer<typeof preprocessingInput>;

function suppliedArchives(archives: Readonly<Record<string, string>>): LibraryResolver {
  const entries = Object.entries(archives);
  try {
    if (entries.length > maxLibraries) throw new ArchiveError(`Archive bundle exceeds ${maxLibraries} libraries.`, true);
    const bytes: Record<string, Uint8Array> = Object.create(null);
    let size = 0;
    for (const [name, encoded] of entries) {
      if (encoded.length % 4 || !paddedBase64.test(encoded))
        throw new ArchiveError('Archive snapshots require standard padded Base64.');
      // RFC 4648 §§3.5 and 4. The spelling must encode the same bits as
      // the decoded bytes, including zero pad bits. Node's decoder is permissive.
      // https://www.rfc-editor.org/rfc/rfc4648.html#section-3.5
      const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
      const length = encoded.length / 4 * 3 - padding;
      if (length > archiveLimits.bytes) throw new ArchiveError(`Archive exceeds ${archiveLimits.bytes} bytes.`, true);
      size += length;
      if (size > maxLibraryBytes) throw new ArchiveError(`Archive bundle exceeds ${maxLibraryBytes} bytes.`, true);
      const decoded = Buffer.from(encoded, 'base64');
      if (decoded.toString('base64') !== encoded)
        throw new ArchiveError('Archive snapshot Base64 is not canonical.');
      bytes[name] = decoded;
    }
    return createMemoryLibraryResolver(bytes);
  } catch (error) {
    if (error instanceof ArchiveError) throw error;
    throw new ArchiveError(error instanceof Error ? error.message : String(error));
  }
}

const archiveBundleHint = 'Use unique archive names and padded Base64 ZIP/JAR snapshots within 64 libraries/64000000 bytes.';
function archiveBundleDiagnostic(error: ArchiveError, hint = error.hint): Diagnostic {
  return { severity: 'error', code: 'schema', path: 'preprocess.archives', message: error.message, hint };
}

/** The transport assigns portable theme:/// and stdlib:/// origins. A
 * request supplies text only, so it cannot bind its own host file identity. */
function suppliedCatalog(catalog: z.infer<typeof catalogInput>) {
  try {
    return createMemorySourceCatalog(catalog);
  } catch (error) {
    if (!(error instanceof CatalogError)) throw error;
    throw new DiagramError([{
      severity: 'error', code: 'schema', path: 'preprocess.catalog',
      message: error.message, hint: error.hint,
    }]);
  }
}

function prepareMcpText(input: unknown, preprocess?: McpPreprocessing, forceCollection = false) {
  if (typeof input !== 'string') {
    if (preprocess?.configurations?.length) throw new DiagramError([{
      severity: 'error', code: 'schema', path: 'preprocess.configurations',
      message: 'Configuration fragments require text input.',
      hint: 'Supply UML/flowchart text, or put presentation directly in the JSON model.',
    }]);
    return undefined;
  }
  if (!preprocess && !usesPreprocessor(input)) return undefined;
  let include;
  try {
    if (preprocess?.modules) include = createMemoryIncludeResolver(preprocess.modules);
  } catch (error) {
    throw new DiagramError([{
      severity: 'error', code: 'schema', path: 'preprocess.modules',
      message: error instanceof Error ? error.message : String(error),
      hint: 'Supply a bounded bundle with unique normalized POSIX module names.',
    }]);
  }
  return validateAutomaticText(input, {
    sourceName: preprocess?.sourceName, includeBehavior: preprocess?.includeBehavior, implicitSkin: preprocess?.implicitSkin,
    variables: preprocess?.variables, include,
    runtime: preprocess?.runtime, configurations: preprocess?.configurations, fonts: preprocess?.fonts, images: preprocess?.images,
    library: preprocess?.archives && suppliedArchives(preprocess.archives),
    catalog: preprocess?.catalog && suppliedCatalog(preprocess.catalog),
  }, forceCollection);
}

const maxMcpImageBytes = 16_000_000;

function mcpImage(image: string, format: 'svg' | 'png' | 'excalidraw', read: 'extract' | 'freshness' = 'extract'): string | Buffer {
  const subject = read === 'extract' ? 'image extraction is' : 'freshness checks are';
  const oversized = () => new ImageMetadataError('metadata-limit', `MCP ${subject} limited to 16000000 decoded bytes.`,
    read === 'extract' ? 'Use a smaller image or the SDK/CLI extraction API.' : 'Use a smaller image or the SDK/CLI API.');
  if (format !== 'png') {
    if (Buffer.byteLength(image) > maxMcpImageBytes) throw oversized();
    return image;
  }
  if (image.length % 4 !== 0 || !paddedBase64.test(image))
    throw new ImageMetadataError('metadata-malformed', 'PNG input must be canonical Base64.',
      read === 'extract' ? 'Supply the PNG image data without a data: URL prefix.' : 'Supply PNG bytes without a data: URL prefix.');
  const png = Buffer.from(image, 'base64');
  if (png.length > maxMcpImageBytes) throw oversized();
  if (png.toString('base64') !== image)
    throw new ImageMetadataError('metadata-malformed', read === 'extract' ? 'PNG input contains noncanonical Base64.'
      : 'PNG Base64 is noncanonical.', read === 'extract' ? 'Supply canonical PNG Base64 bytes.' : 'Supply canonical Base64.');
  if (read === 'extract' && !png.subarray(0, pngSignature.length).equals(pngSignature))
    throw new ImageMetadataError('metadata-malformed', 'PNG input has no PNG signature.',
      'Set format to svg for SVG text, or supply PNG Base64.');
  return png;
}

const annotations = {
  readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false,
};

function jsonResult(data: Record<string, unknown>) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data) }], structuredContent: data };
}

const xmiBudget = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const xmiLimitsInput = z.strictObject({
  maxBytes: xmiBudget.optional(),
  maxDepth: xmiBudget.optional(),
  maxElements: xmiBudget.optional(),
  maxXmlNodes: xmiBudget.optional(),
});

function xmiToolResult(prepared: SemanticXmiExportArtifacts | SemanticXmiImportArtifacts) {
  const manifest = prepared.files.find(file => file.fileName === 'manifest.json')!;
  const artifacts = prepared.files.map(({ fileName, mimeType, bytes, sha256 }) => ({
    fileName, mimeType, bytes, sha256, uri: 'inkstick://native-xmi/' + manifest.sha256 + '/' + fileName,
  }));
  const data = {
    status: 'partial',
    nativeConformance: 'unverified',
    fullModelValidation: false,
    fullInterchangeConformance: false,
    ...('bundle' in prepared ? { bundle: prepared.bundle } : prepared.imported),
    manifest: prepared.manifest,
    artifacts,
  };
  return {
    structuredContent: data,
    content: [
      { type: 'text' as const, text: JSON.stringify(data) },
      ...prepared.files.map((file, index) => ({
        type: 'resource' as const,
        resource: { uri: artifacts[index]!.uri, mimeType: file.mimeType, text: file.content },
      })),
    ],
  };
}

function xmiToolError(error: unknown) {
  const diagnostics = error instanceof SemanticDataError ? error.diagnostics : [{
    severity: 'error', category: 'unsupported-capability', code: 'native-xmi-workflow-unavailable',
    path: '', message: error instanceof Error ? error.message : String(error),
    hint: 'Supply passive native model/XMI data with the exact profile and implemented codec options.',
  }];
  return {
    isError: true,
    ...jsonResult({
      status: diagnostics.every(diagnostic => diagnostic.category === 'inconclusive') ? 'inconclusive' : 'rejected',
      nativeConformance: 'unverified',
      fullModelValidation: false,
      fullInterchangeConformance: false,
      diagnostics,
    }),
  };
}

export interface DiagramServerOptions {
  /** Runtime capability supplied once by the server host. */
  smetana?: SmetanaOptions;
  graphviz?: GraphvizProcessOptions;
}

export function createDiagramServer(options: DiagramServerOptions = {}): McpServer {
  const { smetana } = options;
  const graphviz = options.graphviz ? graphvizProcessOptions(options.graphviz) : undefined;
  const server = new McpServer({ name: 'inkstick', version: packageVersion });
  server.registerTool('inkstick_notations', {
    description: 'List diagram types, notation, renderers and export formats.',
    inputSchema: z.strictObject({ umlVersion: z.enum(supportedUmlVersions).optional() }),
    annotations,
  }, async ({ umlVersion }) => {
    const selected = getUmlBackend(umlVersion ?? defaultUmlVersion);
    const selectedGraph = Object.fromEntries(Object.entries(selected.notation)
      .filter(([type]) => selected.profile.diagramTypes.includes(type as typeof diagramTypes[number])));
    const vocabulary = Object.values(selectedGraph);
    return jsonResult({
      version: 1,
      nativeSemantics: {
        authoring: getNativeUmlAuthoringCapabilities(),
        profiles: getNativeProfileCapabilities(),
        classViews: getNativeClassViewCapabilities(),
        activityViews: getNativeActivityViewCapabilities(),
        stateViews: getNativeStateViewCapabilities(),
        sequenceViews: getNativeSequenceViewCapabilities(),
        timingViews: getNativeTimingViewCapabilities(),
        staticValidation: getNativeStaticValidationCapabilities(),
        classViewTool: 'inkstick_semantic_render',
        inspectTool: 'inkstick_semantic_inspect',
        inspectionTool: 'inkstick_semantic_inspect',
        formats: ['inkstick.uml-model', 'inkstick.uml-workspace', 'inkstick.uml-diagrams', 'inkstick.uml-source-query'],
        sourceCatalogs: [{
          profile: uml22SourceCatalogProfile, nativeVersion: '2.2', scope: 'unmerged-source-metadata',
          semanticPackageMergeImplemented: false, reference: 'docs/metamodel.md',
        }],
        fullModelValidation: false,
        nativeConformance: 'unverified',
        umlDiagramInterchange: false,
        execution: false,
        sourceInspection: {
          profile: uml22SourceCatalogProfile, inputFormat: 'inkstick.uml-source-query',
          metadataOnly: true, assemblyLevels: ['L0', 'L1', 'L2', 'L3', 'LM'], runtimeAssembledModelAdmission: false,
        },
        implementedMetadataReleases: implementedMetamodelReleases,
        implementedSemanticFacetReleases: implementedStructuralSemanticReleases,
        modelInterchange: {
          vendorAdapters: [getEclipseUml2XmiCapabilities()],
          profile: nativeXmiProfile, profiles: nativeXmiProfileInfos, capabilities: nativeXmiCapabilities,
          identities: getNativeXmiIdentityCapabilities(),
          importTool: 'inkstick_semantic_xmi_import', exportTool: 'inkstick_semantic_xmi_export',
          reference: 'docs/semantic-resources.md',
        },
        diagramInterchange: {
          structuralBridge: getNativeStructuralUmlDiCapabilities(),
          profile: umlDiagramXmiProfile,
          offlineSchemas: { option: 'includeSchemas', reference: 'docs/metamodel.md', fullSchemaProductionConformance: false },
          capabilities: umlDiagramXmiCapabilities, profileMode: umlDiagramXmiProfileCapabilities,
          importTool: 'inkstick_semantic_xmi_import', exportTool: 'inkstick_semantic_xmi_export',
          reference: 'docs/metamodel.md',
        },
      },
      types: umlVersion ? selected.profile.diagramTypes : diagramTypes,
      commonNodes: ['note', 'group'],
      commonEdges: ['annotation'],
      sequenceEmptyView: {
        field: 'emptyView', value: true, builder: 'diagram("sequence", {emptyView: true})',
        semantics: 'An intentional empty Sequence retains its page and document fields.',
        reference: 'docs/empty-interactions.md',
      },
      document: textCapabilities.document,
      comments: textCapabilities.comments,
      frameControlDialects: textCapabilities.frameControlDialects,
      associationAttachments: textCapabilities.associationAttachments,
      richText: richTextDiscovery,
      monospacedFonts: { field: 'TextStyle.monospacedFont', ...textCapabilities.monospacedFonts },
      ...(selected.profile.diagramTypes.includes('timing') && { timing: timingDiscovery }),
      cliBatch: {
        commands: ['render', 'validate'], patterns: ['*', '?', '**'], options: ['--exclude', '--recursive', '--output-dir'],
        reference: 'docs/cli-batches.md', semantics: 'Select local files before compiling and exporting each input independently.',
      },
      limitations: [
        'Diagram coverage follows the selected notation and UML edition.',
        'Native UML, fUML and interchange capabilities each report their supported facets and profiles.',
        'Full UML conformance requires more than matching the available diagram vocabulary.',
      ],
      documentSets: {
        ...textCapabilities.documentSets,
        gaps: ['Additional source envelope and document export formats'],
        includeSources: preprocessingCapabilities.moduleSelectors,
        format: 'document-set', version: 1, schemaTool: 'inkstick_schema',
        input: ['JSON', 'named text envelopes'], selection: ['document', 'page'],
        maximumExports: 64, maximumRasterPixels: 64000000,
        visualPages: {
          grid: 'exportOptions.pages', automaticFormat: 'png', sequenceBreak: 'newpage', selection: ['page', 'pages'],
          reference: 'docs/export-sizing.md',
        },
        reference: 'docs/document-sets.md',
      },
      graphNotation: umlVersion ? selectedGraph : notation,
      fontSizes: textCapabilities.fontSizes,
      fontConsumers: textCapabilities.fontConsumers,
      associationQualifiers: textCapabilities.associationQualifiers,
      structuralDeclarationAliases: textCapabilities.structuralDeclarationAliases,
      descriptionDeclarations: textCapabilities.descriptionDeclarations,
      relationshipKeywordCaptions: textCapabilities.relationshipKeywordCaptions,
      relationshipCaptions: textCapabilities.relationshipCaptions,
      captionPlacement: textCapabilities.captionPlacement,
      displayLinks: textCapabilities.displayLinks,
      spacing: textCapabilities.spacing,
      registeredFonts: textCapabilities.registeredFonts,
      externalGraphviz: textCapabilities.externalGraphviz,
      exportOptions: { ...textCapabilities.exportSizing, pagination: textCapabilities.pagination, layoutTrace: textCapabilities.layoutTrace },
      mainframes: textCapabilities.mainframes,
      pageBorders: textCapabilities.pageBorders,
      responsiveColors: textCapabilities.responsiveColors,
      namedSkins: textCapabilities.namedSkins,
      colorModes: textCapabilities.colorModes,
      sequenceExecutions: textCapabilities.sequenceExecutions,
      sequenceFragmentViews: textCapabilities.sequenceFragmentViews,
      sequenceLifetimeViews: textCapabilities.sequenceLifetimeViews,
      selfLoops: textCapabilities.selfLoops,
      implicitEndpoints: textCapabilities.implicitEndpoints,
      messageLabelSpan: textCapabilities.messageLabelSpan,
      sequenceCommandCase: textCapabilities.sequenceCommandCase,
      activityContainers: textCapabilities.activityContainers,
      activityCommandCase: textCapabilities.activityCommandCase,
      statementReaders: textCapabilities.statementReaders,
      declarationOperands: textCapabilities.declarationOperands,
      sequence: {
        ...sequenceModelDiscovery,
        paints: textCapabilities.sequenceLifelinePaints,
        framePlacement: textCapabilities.sequenceFramePlacement,
        pagination: textCapabilities.sequencePages,
        pageBreakFields: textCapabilities.sequencePages.fields,
        numberingFormatFields: ['locale', 'currency'],
        numberingLocale: textCapabilities.sequenceNumberLocales,
        numberFormats: textCapabilities.sequenceNumberFormats,
        arrows: textCapabilities.sequenceArrows,
        captionPlacement: textCapabilities.messageCaptionPlacement,
        messagePlacement: textCapabilities.sequenceMessagePlacement,
        notationStyles: textCapabilities.notationStyles,
        frameFields: ['label', 'secondaryLabel', 'secondaryLabelNotation', 'notation', 'parallel', 'style', 'headerStyle', 'labelTextStyle', 'events'],
        mainframeFields: ['label', 'style', 'headerStyle', 'labelTextStyle'],
        ...(selected.profile.capabilities.combinedFragments && {
          fragmentFields: ['operator', 'notation', 'label', 'parallel', 'style', 'headerStyle', 'labelTextStyle', 'operands'],
          referenceFields: ['over', 'label', 'link', 'style', 'headerStyle', 'labelTextStyle'],
          operandFields: ['guard', 'style', 'events'],
        }),
      },
      graph: {
        ...graphModelDiscovery,
        inlineJson: textCapabilities.inlineJson,
        packageStyles: textCapabilities.packageStyles,
        packagePromotions: textCapabilities.packagePromotions,
        packageBindings: textCapabilities.packageBindings,
        arrowheads: textCapabilities.arrowheads,
        compactSymbolPaints: textCapabilities.compactSymbolPaints,
        nodePaint: textCapabilities.nodePaint,
        strokeGradients: textCapabilities.strokeGradients,
        strokeWidths: textCapabilities.strokeWidths,
        interfaces: {
          source: ['provided', 'required', 'assembly'],
          middle: ['provided', 'assembly-left', 'assembly-right', 'assembly-both'],
          target: ['provided', 'required', 'assembly'],
          fills: textCapabilities.interfaceFills,
        },
        statePaths: textCapabilities.statePaths,
        stateDescriptions: textCapabilities.stateDescriptions,
        keywordCase: textCapabilities.structuralKeywordCase,
        sourceViews: textCapabilities.sourceViews,
        colonStatements: textCapabilities.colonStatements,
        conditionalChains: textCapabilities.activityConditionals,
        flowAnchors: textCapabilities.activityAnchors,
        conditionViews: textCapabilities.conditionViews,
        notationStyles: textCapabilities.notationStyles,
        layoutGroups: textCapabilities.layoutGroups,
        layoutOptions: {
          ...textCapabilities.graphSpacing,
          fields: [...textCapabilities.graphSpacing.fields, 'engine', 'aspectRatio', 'edgeRouting', 'conditionalLayout',
            'swimlaneFrames', 'swimlaneWidth', 'groupInheritance', 'uniformClassifierWidth', 'balanceInterfaceLabels'],
          numericFields: textCapabilities.graphSpacing.fields,
          engines: textCapabilities.layoutEngines,
          aspectRatio: textCapabilities.graphAspectRatio,
          routing: textCapabilities.graphRouting,
          conditionalLayout: textCapabilities.activityConditionals,
          swimlaneFrames: textCapabilities.swimlaneFrames,
          swimlaneSizing: textCapabilities.swimlaneSizing,
          inheritanceGrouping: textCapabilities.inheritanceGrouping,
          interfaceLabelSpace: textCapabilities.interfaceLabelSpace,
        },
        edgeRanking: textCapabilities.edgeRanking,
        edgeLayout: { fields: ['direction', 'length', 'priority'], directions: ['left', 'right', 'up', 'down'],
          semantics: textCapabilities.graphArrowLayout.semantics },
        classifierNotation: textCapabilities.classifierNotations,
        classifierSymbol: textCapabilities.classifierSymbols,
        classifierVisibility: textCapabilities.classifierVisibility,
        structuralNames: textCapabilities.structuralNames,
        descriptionShapes: textCapabilities.descriptionShapes,
        descriptionBlocks: textCapabilities.descriptionBlocks,
        actorStyles: textCapabilities.actorStyles,
        viewConnections: textCapabilities.viewConnections,
        structuralEnds: textCapabilities.structuralEnds,
        relationshipLabels: textCapabilities.relationshipLabels,
        namedNoteConnections: textCapabilities.namedNoteConnections,
        realizations: textCapabilities.realizations,
        clauseClients: textCapabilities.clauseClients,
        clauseSuppliers: textCapabilities.clauseSuppliers,
        mixedClauses: textCapabilities.mixedClauses,
        portIdentities: textCapabilities.portIdentities,
        portCaptions: textCapabilities.portCaptions,
        portMetadata: textCapabilities.portMetadata,
        genericViews: textCapabilities.genericViews,
        classifierSizing: textCapabilities.classifierSizing,
        memberFields: ['name', 'type', 'visibility', 'mandatory', 'static', 'abstract', 'value', 'parameters', 'multiplicity',
          'display', 'literalPrefix', 'filterAsField', 'displayKind', 'textStyle', 'visibilityIconStyle', 'mandatoryIconStyle',
          'link'] as const satisfies readonly (keyof Exclude<Member, string>)[],
        memberPresentation: textCapabilities.memberPresentation,
        memberLinks: textCapabilities.memberLinks,
        mandatoryMembers: textCapabilities.mandatoryMembers,
        visibilityIcons: textCapabilities.visibilityIcons,
        relationshipEndLabels: textCapabilities.relationshipEndLabels,
        interfaceNotation: 'A Class Interface with circle notation uses a measured lollipop. A named compact classifier symbol retains its ordinary relationship markers. An anonymous source stem creates a distinct Interface occurrence.',
        anonymousInterfaces: textCapabilities.anonymousInterfaces,
      },
      text: {
        ...textCapabilities,
        version: 1, maxCharacters: maxTextLength,
        types: textCapabilities.types.filter(type => selected.profile.diagramTypes.includes(type)),
        examples: Object.fromEntries(textCapabilities.types.filter(type => selected.profile.diagramTypes.includes(type))
          .map(type => [type, textCapabilities.examples[type]])),
        structural: textCapabilities.structural.filter(topic => selected.profile.capabilities.ports || !topic.startsWith('port ')),
        sequence: textCapabilities.sequence.filter(topic => selected.profile.capabilities.combinedFragments ||
          !interactionFragmentTopics.some(fragment => fragment === topic)),
      },
      nodeKinds: umlVersion ? nodeKinds.filter(kind => kind === 'group' || kind === 'note' || vocabulary.some(family => family.nodes.includes(kind))) : nodeKinds,
      relationKinds: umlVersion ? relationKinds.filter(kind => kind === 'annotation' || vocabulary.some(family => family.edges.includes(kind))) : relationKinds,
      uml: {
        default: defaultUmlVersion, selected: selected.profile.version, supported: supportedUmlVersions,
        defaultVersion: defaultUmlVersion, supportedVersions: supportedUmlVersions, profiles: umlProfiles,
        stateMachinePolicy: { ...selected.rules.stateMachine, reference: 'docs/uml-editions.md' },
        activityPolicy: { ...selected.rules.activity, reference: 'docs/uml-editions.md' },
        implementationPolicy: { ...selected.rules.implementation, reference: 'docs/uml-editions.md' },
      },
      ...(umlVersion && { selectedUmlVersion: umlVersion, capabilities: selected.profile.capabilities }),
      themes: diagramThemeNames,
      ...(graphviz || smetana ? { layoutExecution: {
        ...(graphviz && { graphviz: 'process' }), ...(smetana && { smetana: 'local Java bridge' }),
        configuration: 'trusted host options',
      } } : {}),
      diagnosticViews: {
        field: 'diagnosticView', kind: 'graphviz', source: 'Standalone testdot',
        canonical: { type: 'class', emptyView: true, nodes: [], edges: [], diagnosticView: { kind: 'graphviz' } },
        runtime: 'Bundled Graphviz or trusted server startup options',
        result: 'diagnosticReport with runtime identity and located diagnostics',
        freshness: textCapabilities.diagnosticViews.freshness, reference: 'docs/diagnostic-views.md',
      },
      renderers: {
        default: 'inkstick', supported: rendererNames,
        selection: 'renderer argument to inkstick_render; independent of theme and UML version',
      },
      preprocessing: {
        ...preprocessingCapabilities, modules: { maximum: maxMemoryModules, characters: maxMemoryModuleCharacters },
        resolver: 'supplied modules', option: 'preprocess', variables: 'supplied JSON data',
        catalogs: { ...preprocessingCapabilities.catalogs, mcp: 'preprocess.catalog: {themes?,themeModules?,standardLibraries?}' },
      },
      sourceMetadata: {
        default: false, sceneDefault: true, formats: ['svg', 'png', 'excalidraw'], renderOption: 'metadata: true', extractTool: 'inkstick_extract',
        maxImageBytes: maxMcpImageBytes, recordVersion: 1, reference: 'docs/source-metadata.md',
      },
      sourceFreshness: {
        formats: ['svg', 'png'], tool: 'inkstick_check_freshness', cli: 'render --skip-fresh',
        maxImageBytes: maxMcpImageBytes, reference: 'docs/source-freshness.md',
        semantics: 'Compare passive source, model, renderer build, raster scale and page receipts.',
      },
      sourceCodecs: {
        encodings: plantUmlSourceEncodings, decodeForms: ['deflate', '~0', '~1', 'unprefixed-zlib', '~h'],
        encodeTool: 'inkstick_encode', decodeTool: 'inkstick_decode', maxSourceBytes: maxMetadataBytes,
        reference: 'docs/source-codecs.md', semantics: 'Passive UTF-8 transport; no source evaluation or rendering.',
      },
      exports: {
        png: { presentations: pngPresentations, option: 'braille: true with format: png', reference: 'docs/braille-png.md' },
        formats: exportFormats,
        imageMap: { format: 'map', units: 'PNG pixels', reference: 'docs/image-maps.md',
          semantics: 'Shared measured hyperlink regions follow the image geometry.' },
        pdf: { reference: 'docs/pdf-export.md', vector: true, units: 'PDF points (1/72 inch)',
          metadata: 'Passive JSON attachments', text: 'Selectable authored captions' },
        latex: { reference: 'docs/latex-export.md', formats: ['latex', 'latex:nopreamble'],
          units: 'TeX big points (1/72 inch)', assets: 'Relative PNG resources' },
        vdx: { reference: 'docs/vdx-export.md', format: 'vdx', units: 'Visio inches', geometry: 'Editable paths with scoped PNG islands' },
        html: { reference: 'docs/html-catalogs.md', families: ['class'], files: 'Classifier pages, index, CSS, and notices',
          options: ['htmlOverview', 'metadata'], coordinates: false },
        excalidraw: { reference: 'docs/excalidraw-scenes.md', defaultRenderer: 'excalidraw', defaultMetadata: true,
          units: 'physical pixels', elements: 'Grouped paths and editable Excalifont text with local appearance media' },
        eps: { reference: 'docs/eps-export.md', textModes: ['outlines', 'selectable'], units: 'PostScript points (1/72 inch)' },
        text: {
          formats: textExportFormats, units: 'terminal cells', families: diagramTypes,
          reference: 'docs/terminal-text.md', maxOutputs: 64, maxOutputBytes: 16_000_000,
        },
        xmi: {
          dialects: xmiDialects, families: ['class', 'object', 'sequence', 'state', ...structuralXmiFamilies],
          coordinates: false, reference: 'docs/drawing-xmi.md',
        },
        scxml: {
          profiles: scxmlProfiles, families: ['state'], reference: 'docs/statechart-export.md',
          coordinates: false,
          execution: 'Passive diagram export or event-only statechart mapping',
        },
      },
    });
  });

  server.registerTool('inkstick_encode', {
    description: 'Encode passive UTF-8 source as a PlantUML Deflate, zlib or hex token.',
    inputSchema: z.object({ source: z.string().max(maxMetadataBytes), encoding: z.enum(plantUmlSourceEncodings).default('deflate') }),
    annotations,
  }, async ({ source, encoding }) => {
    try {
      return jsonResult({ ok: true, encoding, token: encodePlantUmlSource(source, encoding) });
    } catch (error) {
      return { isError: true, ...jsonResult({ ok: false, diagnostics: [imageMetadataDiagnostic(error, 'source')] }) };
    }
  });
  server.registerTool('inkstick_decode', {
    description: 'Decode a PlantUML source token to passive UTF-8 with the original line endings.',
    inputSchema: z.object({ token: z.string().max(maxMetadataBytes * 2 + 2) }),
    annotations,
  }, async ({ token }) => {
    try {
      return jsonResult({ ok: true, source: decodePlantUmlSource(token) });
    } catch (error) {
      return { isError: true, ...jsonResult({ ok: false, diagnostics: [imageMetadataDiagnostic(error, 'token')] }) };
    }
  });

  server.registerTool('inkstick_extract', {
    description: 'Recover passive source and canonical JSON from SVG text, PNG Base64, or Excalidraw scene JSON.',
    inputSchema: z.object({ format: z.enum(['svg', 'png', 'excalidraw']), image: z.string().max(22_000_000) }),
    annotations,
  }, async ({ format, image }) => {
    try {
      const metadata = extractDiagramMetadata(mcpImage(image, format));
      if (!metadata) throw new ImageMetadataError('metadata-missing', 'Image has no embedded source metadata.',
        'Render with metadata: true before extracting.');
      return jsonResult({ ok: true, metadata });
    } catch (error) {
      return { isError: true, ...jsonResult({ ok: false, diagnostics: [imageMetadataDiagnostic(error, 'image')] }) };
    }
  });

  registerNativeAuthoringTool(server, annotations);
  registerNativeInspectionTool(server, annotations);
  registerNativeViewRenderTool(server, annotations);

  server.registerTool('inkstick_semantic_xmi_export', {
    description: 'Export native UML or configured UMLDI JSON with an explicit XMI profile. Returns primary XML, a typed bundle and hashed artifacts. Select diagramProfiles to include primary stereotype applications and includeSchemas to include offline UMLDI XSD files.',
    inputSchema: z.strictObject({
      model: z.unknown(),
      profile: z.enum(semanticXmiProfiles),
      diagramProfiles: z.literal(true).optional(),
      completeApplications: z.boolean().optional(),
      maxProfileSteps: xmiBudget.optional(),
      lossMode: z.enum(['strict', 'allow']).optional(),
      extensionDecision: z.enum(['reject', 'preserve', 'drop']).optional(),
      extensions: z.array(z.unknown()).optional(),
      limits: xmiLimitsInput.optional(),
      maxSteps: xmiBudget.optional(),
      includeSchemas: z.boolean().optional(),
    }),
    annotations,
  }, async ({ model, ...options }) => {
    try {
      return xmiToolResult(prepareSemanticXmiExportArtifacts(model, options));
    } catch (error) {
      return xmiToolError(error);
    }
  });

  server.registerTool('inkstick_semantic_xmi_import', {
    description: 'Import a native UML, Eclipse core or configured UMLDI XMI bundle. Primary XML, document addresses and links are supplied in the request. Returns canonical data, physical XML origins and hashed artifacts.',
    inputSchema: z.strictObject({
      exchange: z.unknown(),
      diagramProfiles: z.literal(true).optional(),
      identities: nativeXmiIdentityOptionsSchema.optional(),
      limits: xmiLimitsInput.optional(),
      maxSteps: xmiBudget.optional(),
      includeSchemas: z.boolean().optional(),
      expandedProfiles: z.boolean().optional(),
      completeApplications: z.boolean().optional(),
      maxProfileSteps: xmiBudget.optional(),
    }),
    annotations,
  }, async ({ exchange, ...options }) => {
    try {
      return xmiToolResult(prepareSemanticXmiImportArtifacts(exchange, options));
    } catch (error) {
      return xmiToolError(error);
    }
  });

  server.registerTool('inkstick_schema', {
    description: 'Get the versioned JSON Schema for an Inkstick diagram or document set.',
    inputSchema: z.strictObject({ kind: z.enum(['diagram', 'document-set']).default('diagram') }),
    annotations,
  }, async ({ kind }) => jsonResult(diagramJsonSchema(kind)));

  server.registerTool('inkstick_validate', {
    description: 'Validate diagram JSON or supported compact text. Supply configuration snapshots in preprocess.configurations, ZIP/JAR libraries in preprocess.archives, captured fonts in preprocess.fonts, and source catalogs in preprocess.catalog. Returns diagnostics with source locations where available.',
    inputSchema: z.strictObject({ diagram: z.unknown(), preprocess: preprocessingInput.optional() }),
    annotations,
  }, async ({ diagram, preprocess }) => {
    try {
      const result = prepareMcpText(diagram, preprocess)
        ?? (isDocumentSetInput(diagram) ? validateDocumentSet(diagram) : validate(diagram));
      return jsonResult({ ok: result.ok, diagnostics: result.diagnostics, ...(result.logs?.length && { logs: result.logs }) });
    } catch (error) {
      if (error instanceof ArchiveError)
        return jsonResult({ ok: false, diagnostics: [archiveBundleDiagnostic(error, archiveBundleHint)] });
      if (!(error instanceof DiagramError)) throw error;
      return jsonResult({ ok: false, diagnostics: error.diagnostics, ...(error.logs?.length && { logs: error.logs }) });
    }
  });

  server.registerTool('inkstick_render', {
    description: 'Render diagrams to SVG, PNG, editable Excalidraw scenes, offline Class catalogs or terminal cells. Export a drawing carrier in XMI or SCXML. Supply configuration snapshots in preprocess.configurations, ZIP/JAR libraries in preprocess.archives, captured fonts in preprocess.fonts, and source catalogs in preprocess.catalog.',
    inputSchema: z.strictObject({
      diagram: z.union([DiagramSchema, DocumentSetSchema, z.string().max(maxTextLength)]),
      preprocess: preprocessingInput.optional(),
      format: z.enum(exportFormats).default('png'),
      braille: z.boolean().default(false),
      renderer: z.enum(rendererNames).optional(),
      scale: z.number().positive().max(8).default(1),
      metadata: z.boolean().optional(),
      htmlOverview: z.boolean().default(true),
      scxmlProfile: z.enum(scxmlProfiles).default('diagram'),
      xmiDialect: z.enum(xmiDialects).default('star'),
      document: z.union([z.string().min(1), z.number().int().positive()]).optional(),
      page: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
      pages: z.enum(['auto', 'all', 'whole']).default('auto'),
      collisions: z.enum(['number', 'error', 'overwrite']).default('number'),
    }),
    annotations,
  }, async ({ diagram, preprocess, format, braille, renderer: requestedRenderer, scale, metadata: requestedMetadata, htmlOverview,
    scxmlProfile, xmiDialect, document, page, pages, collisions }) => {
    let logs: SourceLog[] = [];
    try {
      const pngPresentation = braillePngOption(format, braille);
      const { renderer = 'inkstick', metadata } = drawingExportOptions(format, { renderer: requestedRenderer, metadata: requestedMetadata });
      const prepared = prepareMcpText(diagram, preprocess, document !== undefined);
      logs = prepared?.logs ?? [];
      if (prepared && !prepared.ok) throw new DiagramError(prepared.diagnostics, logs);
      const receipts = logs.length ? { logs } : {};
      const source = prepared?.diagram ?? diagram;
      const sourceDiagnostics = prepared?.diagnostics ?? [];
      const authoredCollection = prepared?.collection === true || isDocumentSetInput(diagram) || document !== undefined;
      const collectionOptions = { format, renderer, smetana, graphviz, scale, metadata, pngPresentation, htmlOverview, scxmlProfile, xmiDialect, document, page, pages, collisions };
      if (format === 'html' || isTextExportFormat(format) || authoredCollection || page !== undefined || pages !== 'auto')
        return await renderMcpDocumentSet(prepared?.documentSet ?? source, collectionOptions, authoredCollection, sourceDiagnostics, logs);
      if (format === 'scxml' || format === 'xmi') {
        const { xml, model, diagnostics: emitted, ...summary } = format === 'xmi'
          ? exportXmi(source, { dialect: xmiDialect, metadata })
          : exportScxml(source, { profile: scxmlProfile, metadata });
        const diagnostics = [...sourceDiagnostics, ...emitted];
        const settings = format === 'xmi' ? { dialect: xmiDialect } : { profile: scxmlProfile };
        const id = createHash('sha256').update(xml).digest('hex').slice(0, 16);
        const output = {
          ...summary,
          sourceDocument: { id: 'document-1', number: 1, count: 1 },
          artifact: { number: 1, count: 1, fileName: 'diagram.' + format, format },
        };
        const result = { format, ...settings, model, diagnostics, outputCount: 1, totalOutputCount: 1, outputs: [output], ...receipts };
        return {
          structuredContent: result,
          content: [
            ...sourceLogContent(logs),
            { type: 'text' as const, text: JSON.stringify({ format, ...settings, outputCount: 1, diagnostics }) },
            { type: 'resource' as const, resource: {
              uri: `inkstick://export/${id}/output-1.${format}`, mimeType: summary.mimeType, text: xml,
            } },
          ],
        };
      }
      const result = prepared ?? validate(source);
      if (!result.ok || !result.diagram) throw new DiagramError(result.diagnostics);
      if (hasAutomaticVisualPages(result.diagram, format))
        return await renderMcpDocumentSet(prepared?.documentSet ?? source, collectionOptions, false, sourceDiagnostics, logs);
      const image = await render(result.diagram, { renderer, metadata, smetana, graphviz, pngPresentation });
      const traces = mcpLayoutTraces();
      const layoutTrace = traces.reference(image.layoutTrace);
      const encoded = await encodeSvgExport(image.svg, format, scale);
      if ((format === 'map' || isPrintExportFormat(format)) && visualArtifactBytes(encoded) > maxMcpVisualBytes)
        throw new RangeError('MCP map and print resources are limited to 64 million bytes. Select a smaller page.');
      if (format === 'excalidraw' && visualArtifactBytes(encoded) > maxMcpVisualBytes)
        throw new RangeError('MCP scene resources are limited to 64 million bytes. Select a smaller page.');
      const id = createHash('sha256').update(image.svg).digest('hex').slice(0, 16);
      const data = {
        width: encoded.width, height: encoded.height, format, renderer: image.renderer,
        ...(pngPresentation && { pngPresentation }),
        scale: format === 'png' || format === 'map' ? scale : 1, diagnostics: [...result.diagnostics, ...image.diagnostics],
        model: result.diagram, document: image.document, ...(image.export && { export: image.export }),
        ...(layoutTrace && {layoutTrace}), ...(image.diagnosticReport && { diagnosticReport: image.diagnosticReport }),
        ...(encoded.imageMap && { imageMap: encoded.imageMap }),
        ...(encoded.vdx && { vdx: encoded.vdx }),
        ...(encoded.latex && { latex: encoded.latex }),
        ...(encoded.scene && { scene: encoded.scene }),
        ...(encoded.outputUnits && { outputUnits: encoded.outputUnits }),
        documentUnits: 'Logical SVG units before model export sizing and PNG raster scale',
      };
      const { width, height, diagnostics } = data;
      const summary = { type: 'text' as const, text: JSON.stringify({ width, height, format, diagnostics }) };
      const blob = Buffer.from(encoded.data).toString('base64');
      const uri = `inkstick://render/${id}/diagram.${exportExtension(format)}`;
      const artifact = format === 'png'
        ? { type: 'image' as const, mimeType: encoded.mimeType, data: blob }
        : { type: 'resource' as const, resource: { uri, mimeType: encoded.mimeType, blob } };
      return { content: [...sourceLogContent(logs), summary, artifact, ...visualAssetResources(uri, encoded.assets), ...traces.resources],
        structuredContent: { ...data, ...receipts, ...traces.fields() } };
    } catch (error) {
      const diagnostics: Diagnostic[] = error instanceof DiagramError ? error.diagnostics :
        error instanceof ArchiveError ? [archiveBundleDiagnostic(error)] : [{
        severity: 'error', code: 'render', path: '$', message: error instanceof Error ? error.message : String(error),
      }];
      const receipts = error instanceof DiagramError ? error.logs ?? logs : logs;
      return {
        ...jsonResult({ ok: false, diagnostics, ...(receipts.length && { logs: receipts }) }),
        isError: true,
      };
    }
  });

  server.registerTool('inkstick_check_freshness', {
    description: 'Compare a supplied SVG or PNG render receipt against current diagram source, configuration snapshots, and selected export settings.',
    inputSchema: z.strictObject({
      format: z.enum(['svg', 'png']),
      braille: z.boolean().default(false),
      image: z.string().max(22_000_000),
      diagram: z.union([DiagramSchema, DocumentSetSchema, z.string().max(maxTextLength)]),
      preprocess: preprocessingInput.optional(),
      renderer: z.enum(rendererNames).optional(),
      scale: z.number().positive().optional(),
      document: z.union([z.number().int().positive(), z.string().min(1)]).optional(),
      page: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
      pages: z.enum(['auto', 'all', 'whole']).optional(),
    }),
    annotations,
  }, async ({ diagram, preprocess, image, format, braille, renderer, scale, document, page, pages }) => {
    try {
      const pngPresentation = braillePngOption(format, braille);
      const carried = mcpImage(image, format, 'freshness');
      const prepared = prepareMcpText(diagram, preprocess, document !== undefined);
      if (prepared && !prepared.ok) throw new DiagramError(prepared.diagnostics, prepared.logs);
      const collection = prepared?.collection ?? isDocumentSetInput(diagram);
      let checked = prepared;
      if (!checked) {
        const single = collection ? undefined : validate(diagram);
        if (single && (!single.ok || !single.diagram)) throw new DiagramError(single.diagnostics, single.logs);
        checked = { ...validateDocumentSet(single?.diagram ?? diagram), collection };
      }
      if (!checked.ok || !checked.documentSet) throw new DiagramError(checked.diagnostics, checked.logs);
      const plan = planFreshExports(checked.documentSet, { format, document, page, pages }, collection);
      if (page === undefined && plan.count !== 1) throw new DiagramError([{
        severity: 'error', code: 'freshness-selection', path: 'document',
        message: 'Choose one document/page for this image freshness check.',
        hint: 'Supply document and page selectors, or pages: whole for one unsplit document.',
      }]);
      const selected = plan.descriptors().next().value!;
      const model = plan.entry(selected.sourceDocument.id).diagram;
      const freshness = checkImageFreshness(carried, model, {
        format, renderer, smetana, graphviz, scale, pngPresentation, page: selected.page,
        ...(collection && { document: selected.sourceDocument }),
      });
      return jsonResult({ ok: true, ...freshness });
    } catch (error) {
      const diagnostics = error instanceof DiagramError ? error.diagnostics : [
        error instanceof ImageMetadataError ? imageMetadataDiagnostic(error, 'image') : {
          severity: 'error', code: 'freshness', path: 'image', message: error instanceof Error ? error.message : String(error),
        },
      ];
      const logs = error instanceof DiagramError ? error.logs : undefined;
      return { isError: true, ...jsonResult({ ok: false, diagnostics, ...(logs?.length && { logs }) }) };
    }
  });

  return server;
}
