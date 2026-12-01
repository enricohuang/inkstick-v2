export { describeLayoutTrace, type LayoutTrace, type LayoutTracePass, type LayoutTraceArtifact } from './render/layout-trace.js';
export { checkGraphviz, graphvizProcessIdentity, GraphvizProcessError, type GraphvizProcessOptions } from './render/graphviz-process.js';
export { checkSmetana, smetanaIdentity, SmetanaError, type SmetanaOptions } from './render/smetana-runtime.js';
export { graphLayoutEngines, bundledGraphLayoutEngines, type GraphLayoutEngine } from './layout-engines.js';
export { mixedClassifierKinds, mixedStateKinds, mixedViewNotation } from './mixed-views.js';
export { stateBoundaryOwners, stateNotations, stateSymbol, stateSymbolDefinitions, stateSymbols, type StateNotation, type StateSymbol } from './state-symbols.js';
export { classifierNotations, classifierNotationDefinitions, classifierViewNotation, type ClassifierNotation } from './classifier-notations.js';
export { classifierSymbols, nodeNotations, nodeNotation, type ClassifierSymbol, type NodeNotation } from './classifier-symbols.js';
export * from './model.js';
export {
  actionTypes, activityShapes, activityStereotypeShapes, activityViewShape,
  type ActionType, type ActivityGlyph, type ActivityShape,
} from './activity-shapes.js';
export { NodeNameIndex, nodeQualifiedName } from './names.js';
export { nodeStereotypes, nodeStereotypeLabels } from './stereotypes.js';
export { descriptionShapeDefinitions, descriptionShapes, type DescriptionShapeDefinition } from './description-shapes.js';
export { JsonDataSchema, jsonData, jsonDataText, type JsonData } from './json-data.js';
export { subdiagramLimits, type SubdiagramReference } from './subdiagrams.js';
export { createSourceDecoder, SourceDecodingError, type SourceDecoder } from './source-decoding.js';
export { obfuscate, obfuscateDiagram, obfuscateDocumentSet } from './obfuscation.js';
export { sourceKeywords, sourceLanguage, textDiagramTypes } from './source-language.js';
export { textCapabilities } from './text-capabilities.js';
export { createMemorySourceCatalog, combineSourceCatalogs, CatalogError, catalogLimits, type SourceCatalog, type SourceCatalogOptions,
  type StandardLibraryInfo, type StandardLibraryModules, type StandardLibrarySource, type CatalogModule, type ThemeSource,
} from './preprocess/catalog.js';
export { createFileSourceCatalog, type FileSourceCatalogOptions } from './preprocess/catalog-files.js';
export { builtinThemeNames } from './preprocess/stock-themes.js';
export { fontFace, fontFamily, FontFaceSchema, FontFamilySchema, FontsSchema, FontAliasesSchema, FontAssetError,
  type FontFace, type FontFamily, type Fonts, type FontAliases } from './fonts.js';
export * from './uml.js';
export { multiplicityContains, parseMultiplicity, type MultiplicityRange, type MultiplicityResult } from './multiplicity.js';
export { DiagramError, formatDiagnostic, type Diagnostic, type SourceLocation, type SourceSpan, type SourceLog } from './diagnostics.js';
export { validateModel, parseModel, type ValidationResult } from './validate.js';
export { validate, validateAsync, parseDiagram, parseDiagramAsync, parseText, parseTextAsync, parseSequenceText } from './compile.js';
export { compileText, compileTextAsync, sourceLocation, maxTextLength, type SourceMap, type TextCompilation, type TextDiagramInput } from './text.js';
export { diagram, GraphBuilder, SequenceBuilder, TimingBuilder } from './builder.js';
export { resolveSpotStyle, resolveStyle, type StyleEnvironment, type StyleSubject } from './styles.js';
export { applyStyleRules } from './style-projection.js';
export { captureStyleTrace, type StyleTrace, type StyleTraceContext } from './style-trace.js';
export { planExportPages, renderExportPage, type PageGridLayout, type PageViewport, type PageRenderResult, type LogicalPageViewport } from './render/export-pages.js';
export type { PageExportSummary } from './render/page-sources.js';
export { resolveExportSize, type ExportLayout } from './render/export-size.js';
export {
  render, renderSvg, renderPng, renderPage, renderPages, iteratePages, pageExportCount, renderPageFromResult,
  prepareSubdiagrams, type RenderResult,
} from './render.js';
export { layoutGraph, type GraphLayout } from './render/graph.js';
export { checkBundledGraphviz } from './render/bundled-graphviz.js';
export { graphvizDiagnosticReport, type GraphvizDiagnosticReport } from './render/graphviz-diagnostic-view.js';
export { getRenderingBackend, rendererNames, type RendererName, type RenderOptions, type RenderingBackend } from './render/backend.js';
export { layoutDocument, type DocumentBlock, type DocumentBlockKind, type DocumentLayout } from './render/document.js';
export { layoutSequence, type SequenceLayout, type SequencePageBoundary, type SequencePageWindow } from './render/sequence.js';
export type { ResponsiveAppearance } from './render/svg-appearance.js';
export { svgToPng } from './render/png.js';
export { pngPresentations, type PngPresentation } from './render/png-presentation.js';
export { maxEpsPagePoints, svgEpsViewport, svgToEps, type EpsOptions, type EpsViewport } from './render/eps.js';
export { iterateEpsDocuments, renderEps, type EpsRenderResult } from './render/eps-documents.js';
export { maxPdfPagePoints, svgPdfViewport, svgToPdf, svgsToPdf, type PdfOptions, type PdfViewport } from './render/pdf.js';
export { renderPdf } from './render/pdf-documents.js';
export {
  renderLatex, svgToLatex, svgLatexViewport, maxLatexPagePoints, latexMimeType,
  type LatexOptions, type LatexAsset, type LatexFallback, type LatexResult, type LatexViewport, type LatexRenderResult,
} from './render/latex.js';
export { iterateLatexDocuments, renderLatexDocuments } from './render/latex-documents.js';
export {
  renderVdx, svgToVdx, svgVdxViewport, vdxNamespace, vdxMimeType, maxVdxPageInches,
  type VdxOptions, type VdxViewport, type VdxResult, type VdxRenderResult, type VdxFallback,
} from './render/vdx.js';
export { iterateVdxDocuments, renderVdxDocuments } from './render/vdx-documents.js';
export { exportHtml, htmlClassifierKinds, maxHtmlBytes, maxHtmlFiles, type HtmlOptions, type HtmlFile, type HtmlResult } from './export/html.js';
export { exportHtmlDocuments, iterateHtmlDocuments, type HtmlDocumentOptions, type HtmlDocumentResult } from './export/html-documents.js';
export { svgToExcalidraw } from './render/excalidraw-scene.js';
export { iterateExcalidrawDocuments, renderExcalidraw, type ExcalidrawRenderResult } from './render/excalidraw-documents.js';
export {
  excalidrawMimeType, maxSceneBytes, maxSceneElements, maxScenePoints,
  type ExcalidrawElement, type ExcalidrawFile, type ExcalidrawOptions, type ExcalidrawResult,
  type ExcalidrawScene, type ExcalidrawSidecar, type SceneFallback,
} from './render/excalidraw-file.js';
export { imageMapMimeType, renderImageMap, renderMappedPng, svgToImageMap,
  type ImageMapArea, type ImageMapOptions, type ImageMapRenderResult, type ImageMapResult, type MappedPngResult,
} from './render/image-map.js';
export { maxTerminalCells, maxTerminalColumns, maxTerminalRows, terminalWidth } from './render/terminal-width.js';
export {
  iterateTextDocumentExports, iterateTextPages, renderText, renderTextDocuments, renderTextPage, renderTextPages,
  textExportFormats, type TextDocumentExportOptions, type TextDocumentRenderResult,
  type TextExportFormat, type TextPage, type TextRenderOptions, type TextRenderResult,
} from './render/text-export.js';
export { exportFormats, type ExportFormat } from './render/export-format.js';
export {
  decodePlantUmlSource, encodePlantUmlSource, plantUmlSourceEncodings, type PlantUmlSourceEncoding,
} from './source-codecs.js';
export { ImageMetadataError, maxMetadataBytes, type ImageMetadataErrorCode } from './image-errors.js';
export {
  extractDiagramMetadata, extractSource, maxImageBytes, withPngMetadata, withSvgMetadata, type DiagramMetadata,
} from './image-metadata.js';
export {
  preprocessText, preprocessTextAsync, preprocessingCapabilities, includeBehaviors, type AsyncIncludeResolver, type AsyncPreprocessOptions,
  type ExpandedLine, type IncludeBehavior, type IncludeRequest, type IncludeResolver, type IncludeSource,
  type PreprocessedSource, type PreprocessLog, type PreprocessOptions, type PreprocessResult, type PreprocessRuntimeOptions,
  type PreprocessValue,
} from './preprocess/index.js';
export type { SourceDefinition } from './preprocess/definitions.js';
export { createMemoryIncludeResolver } from './preprocess/memory.js';
export { createFileIncludeResolver } from './preprocess/files.js';
export { createWebIncludeResolver, type WebIncludeResolverOptions } from './preprocess/web.js';
export { ArchiveError, archiveLimits, ZipArchiveReader } from './archive.js';
export {
  createArchiveLibrary, type ArchiveLibraryOptions, type SourceLibrary, type LibraryImage,
} from './preprocess/archive-library.js';
export {
  createFileLibraryResolver, createMemoryLibraryResolver, createWebLibraryResolver, type LibraryResolver, type AsyncLibraryResolver,
} from './preprocess/library-resolvers.js';
export { notation } from './registry.js';
export {
  getUmlMetamodelCatalog, semanticUmlReleases, implementedMetamodelReleases, MetamodelCatalogError,
  type UmlMetamodelCatalog, type SemanticUmlRelease, type MetamodelArtifact, type MetamodelDefinition,
  type MetamodelProperty, type MetamodelLiteral, type MetamodelSource, type MetamodelSourceIssue, type CatalogErrorCode,
} from './semantic/catalog.js';
export {
  parseUmlModelJson, serializeUmlModelJson, SemanticDataError, SemanticReferenceIndex,
  type UmlModelDocument, type UmlModelResource, type UmlModelElement, type UmlModelAtom,
  type UmlModelReference, type SemanticDiagnostic, type SemanticDiagnosticCategory,
  type SemanticReferenceUse, type SemanticReferenceResolution, type UmlProfileIdentity,
  type UmlProfileBinding, type UmlStereotypeApplication, type UmlProfileData,
} from './semantic/resources.js';
export { SemanticResourceRepository, type SemanticResourceTransaction, type SemanticReferencePolicy } from './semantic/repository.js';
export { NativeOwnershipIndex, type UmlModelIdentity } from './semantic/ownership.js';
export {
  getNativeStructuralPolicy, hasNativeStructuralPolicy, implementedStructuralSemanticReleases,
  type NativeStructuralPolicy, type StructuralSemanticRelease,
} from './semantic/structural-policy.js';
export { NativeStoredPropertyIndex, type NativeStoredPropertyReport } from './semantic/properties.js';
export { NativeReferenceRelations } from './semantic/relations.js';
export { NativeMultiplicityIndex, type NativeMultiplicity, type NativeMultiplicityResult } from './semantic/multiplicity.js';
export { NativeClassifierIndex, type NativeClassifierFeatureReport } from './semantic/classifiers.js';
export { NativeAssociationIndex, type NativeAssociationReport } from './semantic/associations.js';
export { edgeNotation, type EdgeNotation } from './render/edges.js';
export { layoutTiming, type TimingLayout } from './render/timing.js';
export {
  analogRange, clockCycleBounds, clockCycleView, clockNeedsEnvelope, clockValueAt, maxClockPeriods,
  type ClockCyclePoint, type ClockCycleView,
  timingValueAt, timingIntervals, timingValueLabel, timingStateLabel, timingWindow, type TimingInterval, type TimingWindow,
} from './timing.js';
export { formatTimingDate, formatTimingTime, normalizeTimingDate, timingDatePattern, timingX } from './timing-time.js';
export {
  nativePrimitiveTypeNames, nativePrimitiveTypesLibrary, NativePrimitiveTypeIndex,
  type NativePrimitiveTypeName, type NativePrimitiveKind, type NativePrimitiveTypesLibrary, type NativePrimitiveDomainBinding,
} from './semantic/primitive-types.js';
export {
  NativeValueSpecificationIndex, nativeValueQueryNames, parseNativeValueQueryRequests,
  type NativeValueQueryName, type NativeValueQueryValue, type NativeValueQueryRequest, type NativeValueQueryResult,
} from './semantic/value-specifications.js';
export { NativeInstanceIndex, type NativeInstanceReport } from './semantic/instances.js';
export type { NativePrimitiveSlotValue, NativePrimitiveSlotTypeCheck, NativePrimitiveSlotReport } from './semantic/primitive-slots.js';
export { NativePortIndex, type NativePortReport } from './semantic/ports.js';
export { NativeBehaviorIndex, type NativeBehaviorMethodReport } from './semantic/behaviors.js';
export { NativeOperationIndex, type NativeOperationReport, type NativeOperationSignature } from './semantic/operations.js';
export { NativeUseCaseIndex } from './semantic/use-cases.js';
export { parseNativeOclExpression, type NativeOclExpressionDocument, type NativeOclExpressionNode } from './semantic/ocl-expression.js';
export type { NativeOclValue, NativeOclScalar, NativeOclCollection, NativeOclCollectionKind, NativeOclType } from './semantic/ocl-values.js';
export { NativeOclIndex, type NativeOclEvaluation, type NativeOclRuleReport } from './semantic/ocl.js';
export {
  NativePropertySubsettingIndex, type NativeSubsettingContext, type NativePropertySubsettingDecision,
  type NativePropertySubsettingReport,
} from './semantic/property-subsetting.js';
export { NativePropertyIndex, type NativePropertyReport } from './semantic/property-rules.js';
export { NativeCallActionIndex, type NativeCallReport, type NativeCallSignature } from './semantic/calls.js';
export { NativeTemplateIndex, type NativeTemplateReport, type NativeTemplateScopeReport, type NativeTemplateStatus, type NativeTemplateBinding } from './semantic/templates.js';
export { parseNativeTemplateTransferRequests, parseNativeClassifierCompositionRequests, type NativeTemplateTransfer, type NativeTemplateFragment, type NativeTemplateMethodFragment } from './semantic/template-transfer.js';
export type { NativeClassifierComposition } from './semantic/template-composition.js';
export type { NativeTemplateEffectiveReport, NativeTemplateEffectiveViolation } from './semantic/template-effective.js';
export { createNativeUmlProfile, type NativeProfileDefinition } from './semantic/profile-builder.js';
export { nativeProfileLibraries, nativeProfileTargets, type NativeProfileTarget } from './semantic/profile-library.js';
export { nativeExpandedProfileLibraries, nativeExpandedProfileTargets, type NativeExpandedProfileTarget } from './semantic/expanded-profile-library.js';
export { redefinitionContextValid, type RedefinitionContextGraph } from './semantic/redefinition-context.js';
export { NativeRedefinitionIndex, type NativeRedefinitionDecision, type NativeRedefinitionReport } from './semantic/redefinitions.js';
export {
  NativeProfileIndex, type NativeProfileInfo, type NativeProfileReport, type NativeStereotypeDefinition,
  type NativeExpandedStereotypeDefinition, type NativeProfileExtensionBinding,
} from './semantic/profiles.js';
export { NativeProfileTagIndex, type NativeProfileTagReport, type NativeTagDomain, type NativeTagDefinition, type NativeTaggedValues } from './semantic/profile-tags.js';
export {
  NativeProfileApplicationIndex, applyNativeUmlProfile, applyNativeUmlStereotype,
  type NativeProfileApplicationInfo, type NativeStereotypeApplicationInfo, type NativeProfileApplicationReport,
} from './semantic/profile-applications.js';
export { NativeOwnershipRepository, NativeOwnershipTransaction } from './semantic/native-repository.js';
export { NativeProfileRepository } from './semantic/profile-repository.js';
export { getNativeProfileCapabilities, nativeProfileSources } from './semantic/profile-capabilities.js';
export { editNativeProfiles, nativeProfileEditRequestSchema, type NativeProfileEditRequest, type NativeProfileEditResult } from './semantic/profile-edits.js';
export { parseNativeProfileDisplay, type NativeProfileDisplay, type NativeProfileCaptionBinding } from './semantic/profile-captions.js';
export { nativeStructuralTypeOptionsSchema, parseNativeStructuralTypeOptions, type NativeStructuralTypeBinding, type NativeStructuralTypeKind } from './semantic/structural-types.js';
export type { NativeAssociationEndModifierBinding, NativeAssociationModifierTarget } from './semantic/association-end-modifiers.js';
export type { NativeAssociationQualifierBinding } from './semantic/association-qualifiers.js';
export { nativeMemberViewOptionsSchema, parseNativeMemberViewOptions, type NativeMemberViewBinding } from './semantic/member-views.js';
export {
  nativeTemplateViewOptionsSchema, parseNativeTemplateViewOptions,
  type NativeTemplateViewBinding, type NativeTemplateFormalView, type NativeTemplateMemberViewBinding,
} from './semantic/template-views.js';
export {
  nativeMemberValueOptionsSchema, parseNativeMemberValueOptions,
  type NativeMemberValueBinding, type NativeMemberDefaultBinding, type NativeMemberValueContext,
} from './semantic/member-values.js';
export {
  nativeAssociationViewOptionsSchema, parseNativeAssociationViewOptions,
  type NativeAssociationBinding, type NativeAssociationEndBinding, type NativeNaryAssociationBinding,
  type NativeAssociationClassBinding, type NativeAssociationEndOwnershipBinding,
} from './semantic/association-captions.js';
export { exportNativeXmi, importNativeXmi } from './semantic/xmi.js';
export {
  getNativeXmiIdentityCapabilities, type NativeXmiIdentityOptions,
  type NativeXmiIdentityDefinition, type NativeXmiIdentityReport,
} from './semantic/xmi-identities.js';
export {
  nativeXmiProfile, native25XmiProfile, nativeXmiProfiles, nativeXmiProfileInfo, nativeXmiProfileInfos,
  getNativeXmiProfileInfo, nativeXmiCapabilities, nativeXmiDefaultLimits, type NativeXmiProfileId,
  type NativeXmiProfileInfo, type NativeXmiBundle, type NativeXmiResource, type NativeXmiPreservation,
  type NativeXmiPropertyPreservation, type NativeXmiExtension, type NativeXmiOrigin,
  type NativeXmiImport, type NativeXmiImportOptions, type NativeXmiExportOptions, type NativeXmiLimits,
} from './semantic/xmi-types.js';
export {
  prepareNativeXmiExportArtifacts, prepareNativeXmiImportArtifacts, parseNativeXmiExtensions,
  type NativeXmiArtifact, type NativeXmiArtifactManifest, type NativeXmiExportArtifacts,
  type NativeXmiImportArtifacts,
} from './semantic/xmi-artifacts.js';
export {
  eclipseUml2XmiProfile, getEclipseUml2XmiCapabilities, exportEclipseUml2Xmi, importEclipseUml2Xmi,
  type EclipseUml2XmiOptions, type EclipseUml2XmiBundle, type EclipseUml2XmiImport,
  type EclipseUml2AdapterReport, type EclipseUml2TransportAnnotation,
} from './semantic/eclipse-uml2-xmi.js';
export {
  prepareEclipseUml2XmiExportArtifacts, prepareEclipseUml2XmiImportArtifacts,
  type EclipseUml2XmiArtifactManifest, type EclipseUml2XmiExportArtifacts, type EclipseUml2XmiImportArtifacts,
} from './semantic/eclipse-uml2-xmi-artifacts.js';
export {
  semanticXmiProfiles, selectSemanticXmiProfile, parseSemanticXmiExtensions,
  prepareSemanticXmiExportArtifacts, prepareSemanticXmiImportArtifacts,
  type SemanticXmiProfile, type SemanticXmiExportOptions,
  type SemanticXmiExportArtifacts, type SemanticXmiImportArtifacts,
  type DiagramXmiArtifactManifest, type DiagramXmiExportArtifacts, type DiagramXmiImportArtifacts,
} from './semantic/semantic-xmi-artifacts.js';
export {
  getUmlDiagramInterchangeCatalog, uml251DiagramCatalogProfile,
  type UmlDiagramInterchangeCatalog, type DiagramMetamodelConstraint,
} from './semantic/diagram-catalog.js';
export {
  MetamodelSourceGraphError, type MetamodelSourceGraphErrorCode, type MetamodelSourceIdentity,
  type MetamodelSourceReference, type MetamodelGraphEntry, type QualifiedMetamodelProperty,
  type QualifiedMetamodelLiteral,
} from './semantic/metamodel-source-graph.js';
export {
  parseUmlDiagramJson, serializeUmlDiagramJson, diagramElementRecord, diagramDataValue, diagramPropertyKey,
  type UmlDiagramDocument, type UmlDiagramResource, type UmlDiagramElement, type UmlDiagramAtom,
  type UmlDiagramDataValue,
} from './semantic/diagram-resources.js';
export { inspectUmlDiagramDataValue, type UmlDiagramValueInspection } from './semantic/diagram-values.js';
export {
  UmlDiagramIndex, UmlDiagramRepository, inspectUmlDiagramDocument, inspectUmlDiagramRules,
  type UmlDiagramOptions, type UmlDiagramInspection, type UmlDiagramView, type UmlDiagramOccurrence,
  type UmlDiagramStyleValue,
} from './semantic/diagram-index.js';
export {
  sourceLimitedUmlDiRules, dependencyLimitedUmlDiRules, type UmlDiRuleCheck, type UmlDiagramRuleReport,
} from './semantic/diagram-rules.js';
export {
  UmlDiagramXmiBindingIndex, getUmlDiagramXmiBindings, umlDiagramXmiBindingProfile,
  type UmlDiagramXmiNamespace, type UmlDiagramXmiClassifierName, type UmlDiagramXmiFeatureBinding,
  type UmlDiagramXmiBindingReport,
} from './semantic/diagram-xmi-bindings.js';
export { exportUmlDiagramDataXmi, importUmlDiagramDataXmi } from './semantic/diagram-xmi-data.js';
export { umlDiagramXmiProfile, umlDiagramXmiConfiguration } from './semantic/diagram-xmi-options.js';
export { exportUmlDiagramXmi, importUmlDiagramXmi, umlDiagramXmiDocumentHash } from './semantic/diagram-xmi.js';
export {
  umlDiagramXmiCapabilities, umlDiagramXmiProfileCapabilities, type UmlDiagramXmiImportOptions, type UmlDiagramXmiCapabilities,
  type UmlDiagramXmiBundle, type UmlDiagramXmiImport, type UmlDiagramXmiExportOptions,
  type UmlDiagramXmiPreservation, type UmlDiagramXmiExtension,
} from './semantic/diagram-xmi-types.js';
export {
  generateUmlDiagramXmiSchemas, type UmlDiagramXmiSchemaSet, type UmlDiagramXmiSchemaOptions,
} from './semantic/diagram-xmi-schemas.js';
export {
  associationEndsSchema, associationEndSelectorSchema, naryAssociationEndBindingsSchema,
  parseUmlWorkspaceJson, serializeUmlWorkspaceJson, SemanticWorkspaceBindings, SemanticWorkspaceRepository,
  SemanticWorkspaceTransaction, type UmlModelWorkspace, type UmlSemanticView, type UmlViewOccurrence,
  type UmlAssociationEndSelector, type UmlBindingProjection,
} from './semantic/workspace.js';
export type { UmlInteractionViewData } from './semantic/interaction-view-data.js';
export type { UmlTimingViewData } from './semantic/timing-view-data.js';
export {
  projectNativeClassView, type NativeClassViewOptions, type NativeClassViewProjection,
  type NativePresentationBinding, type NativeMemberBinding, type NativeRelationshipBinding,
} from './semantic/project-class.js';
export { renderNativeClassView, type NativeClassRenderOptions, type NativeClassRenderResult } from './semantic/render-native-class.js';
export { getNativeStructuralUmlDiCapabilities, type NativeStructuralUmlDiOptions, type NativeStructuralUmlDiView } from './semantic/structural-umldi.js';
export {
  getNativeClassViewCapabilities, nativeOperationViewOptionsSchema, parseNativeOperationViewOptions,
  type NativeOperationBinding, type NativeOperationPartBinding,
} from './semantic/operation-captions.js';
export {
  nativeInterfaceViewOptionsSchema, parseNativeInterfaceViewOptions,
  type NativeInterfaceBinding, type NativeInterfaceRealizationBinding,
} from './semantic/interface-views.js';
export type { RenderFingerprint } from './render-fingerprint.js';
export {
  createRenderFingerprint, checkRenderFingerprint, checkImageFreshness, withRenderFingerprint,
  type FreshnessOptions, type FreshnessResult,
} from './source-freshness.js';
export {
  prepareNativeClassViewArtifacts, type NativeViewArtifact, type NativeViewArtifactManifest,
  type NativeViewArtifactSet, type NativeViewArtifactOptions,
} from './semantic/view-artifacts.js';
export {
  inspectNativeDocument, inspectNativeUmlModel, type NativeInspectionOptions, type NativeInspectionFacet,
  type NativeUmlInspection, type NativeSemanticInspection, type NativeWorkspaceInspection,
} from './semantic/inspect.js';
export { packageMergeOrder, type PackageMergeGraph } from './semantic/package-merge-graph.js';
export {
  mergePackageCharacteristics, mergePackageMultiplicityTraits, source22PackageMergeCharacteristics,
  parseNativePackageMergeTraitRequests, type PackageMergeTraits, type PackageMergeTraitVersion,
  type PackageMergeMultiplicityTraits, type NativePackageMergeTraitRequest,
} from './semantic/package-merge-traits.js';
export { selectPackageMergeType, type PackageMergeTypeGraph, type PackageMergeTypeSelection } from './semantic/package-merge-types.js';
export { NativePackageMergeIndex, type NativePackageMergeTraitProjection } from './semantic/package-merges.js';
export {
  expandPackageMergeTree, combinePackageMergeCopyNodes,
  type PackageMergeSourceNode, type PackageMergeCopyNode, type PackageMergeExpansionGraph,
} from './semantic/package-merge-expansion-graph.js';
export {
  parseNativePackageMergeExpansionQueries, parseNativePackageMergeExpansionOptions, parseNativePackageMergeExpansionRequests,
  type NativePackageMergeExpansionOptions, type NativePackageMergeNormalizationOptions,
  type NativePackageMergeTypeChoice, type NativePackageMergeExpansionQuery,
} from './semantic/package-merge-traits.js';
export type {
  NativePackageMergeExpansion, NativePackageMergeNormalization, NativePackageMergeResult, NativePackageMergeTypeResolution,
} from './semantic/package-merge-expansion.js';
export type { NativePackageMergeRedefinitionResolution } from './semantic/package-merge-redefinitions.js';
export type { NativePackageMergeSubsettingResolution } from './semantic/package-merge-subsetting.js';
export {
  getUml22SourceCatalog, uml22SourceCatalogProfile,
  type Uml22SourceCatalog, type Uml22SourceLevel, type Uml22SourceDependency,
} from './semantic/native22-catalog.js';
export {
  assembleUml22Metamodel, mergeUml22EnumerationLiterals, uml22AssemblyProfile,
  type Uml22MetamodelAssembly, type Uml22AssemblyNode, type Uml22AssemblyReference, type Uml22AssemblyPending,
  type Uml22SourceTypeReconstruction,
} from './semantic/native22-assembly.js';
export {
  inspectUml22Assembly,
  type Uml22AssemblyInspection, type Uml22RedefinitionCheck, type Uml22ConstraintSourceComparison,
} from './semantic/native22-assembly-checks.js';
export {
  inspectUmlMetamodelSource, type UmlMetamodelSourceQuery, type UmlMetamodelSourceInspection,
} from './semantic/source-inspect.js';
export {
  NativeActivityIndex, type NativeActivityDecision, type NativeObjectFlowSemanticDecision,
  type NativeObjectNodeSemanticDecision, type NativeDecisionNodeSemanticDecision, type NativeActivitySourceIssue,
  type NativeActivityReport,
} from './semantic/activities.js';

export {
  nativeNodeQueryNames, parseNativeNodeQueryRequests, type NativeNodeQueryName,
  type NativeNodeQueryRequest, type NativeNodeQueryResult,
} from './semantic/node-query-requests.js';
export { NativePinIndex, type NativePinReport, type NativePinQuerySource } from './semantic/pins.js';

export { NativeLoopIndex, type NativeLoopReport } from './semantic/loops.js';
export { NativeConditionalIndex, type NativeConditionalReport } from './semantic/conditionals.js';

export {
  projectNativeActivityView, projectNativeActivityViews, getNativeActivityViewCapabilities,
  type NativeActivityViewSelection, type NativeActivityViewSetOptions, type NativeActivityViewSetProjection,
  type NativeActivityViewOptions, type NativeActivityViewProjection, type NativeActivityNodeBinding,
  type NativeActivityFlowBinding,
} from './semantic/project-activity.js';

export { NativeActivityWorkspaceRepository, type NativeActivityWorkspaceOptions } from './semantic/activity-workspace.js';
export {
  prepareNativeActivityViewArtifacts, type NativeActivityArtifactOptions,
} from './semantic/activity-view-artifacts.js';
export {
  renderNativeActivityView, type NativeActivityRenderOptions, type NativeActivityRenderResult,
} from './semantic/render-native-activity.js';

export {
  NativeFumlLiteralEvaluator, parseFumlLiteralRequest, fumlLiteralSources,
  type FumlLocusOptions, type FumlLiteralRequest, type FumlPrimitiveValue,
  type FumlLiteralEvaluation, type FumlLiteralTraceEvent,
} from './execution/fuml-literals.js';

export {
  NativeFumlValueEvaluator, fumlValueSources,
  type FumlValue, type FumlFeatureValue, type FumlDataValue, type FumlEnumerationValue,
  type FumlValueEvaluation, type FumlInstanceEvaluation, type FumlValueTraceEvent,
  type FumlReferenceValue, type FumlRuntimeIdentity,
} from './execution/fuml-values.js';

export {
  NativeFumlExecutionParameters, fumlParameterSources,
  type FumlParameterValue, type FumlParameterCommand, type FumlParameterSnapshot,
  type FumlParameterOperations, type FumlParameterOutcome, type FumlParameterTraceEvent,
} from './execution/fuml-parameters.js';

export {
  NativeFumlLocusEvaluator, fumlObjectSources, type FumlObjectValue, type FumlLocusSnapshot, type FumlLocusEvaluation,
  type FumlActivityExecutionValue, type FumlExtensionalObject,
} from './execution/fuml-locus.js';
export { fumlInvocationSources } from './execution/fuml-invocation-sources.js';

export {
  NativeFumlActivityExecutor, fumlActivationSources, type FumlBehaviorExecution, type FumlExecutionContext,
  type FumlActivityExecution, type FumlActivityInput, type FumlExecutionTraceEvent,
} from './execution/fuml-activities.js';
export type { FumlActivityActivationGroup, FumlActivityToken } from './execution/fuml-activity-types.js';
export { fumlActivitySources } from './execution/fuml-activity-sources.js';
export { fumlRoutingSources } from './execution/fuml-routing-sources.js';
export { parseFumlExecutionRequest, type FumlExecutionRequest } from './execution/fuml-execution-request.js';

export {
  projectNativeStateView, type NativeStateViewOptions, type NativeStateViewProjection,
  type NativeStateNodeBinding, type NativeStateTransitionBinding, type NativeStateBehaviorBinding,
} from './semantic/project-state.js';

export {
  projectNativeStateViews, getNativeStateViewCapabilities, NativeStateWorkspaceRepository, type NativeStateViewSelection,
  type NativeStateViewSetOptions, type NativeStateViewSetProjection, type NativeStateWorkspaceOptions,
} from './semantic/state-workspace.js';

export { prepareNativeStateViewArtifacts, type NativeStateArtifactOptions } from './semantic/state-view-artifacts.js';
export { renderNativeStateView, type NativeStateRenderOptions, type NativeStateRenderResult } from './semantic/render-native-state.js';

export {
  describeNativeInteraction, NativeInteractionViewIndex, nativeMessageSorts,
  type NativeInteractionOptions, type NativeInteractionValue, type NativeInteractionDescription,
  type NativeInteractionLifeline, type NativeInteractionFragment, type NativeInteractionScope,
  type NativeInteractionMessage, type NativeInteractionOrderFact,
} from './semantic/native-interaction.js';
export {
  projectNativeSequenceView, nativeSequencePresentationId,
  type NativeSequenceViewOptions, type NativeSequenceViewProjection, type NativeSequenceBinding,
  type NativeSequenceMessageBinding, type NativeSequenceExecutionBinding,
} from './semantic/project-sequence.js';
export type { NativeSequenceScopeOrder, NativeSequenceScopeFact } from './semantic/sequence-view-order.js';
export {
  projectNativeSequenceViews, NativeSequenceWorkspaceRepository, getNativeSequenceViewCapabilities,
  type NativeSequenceViewSelection, type NativeSequenceViewSetOptions, type NativeSequenceViewSetProjection,
  type NativeSequenceWorkspaceOptions,
} from './semantic/sequence-workspace.js';
export { prepareNativeSemanticViewArtifacts, type NativeSemanticViewArtifactOptions } from './semantic/native-view-artifacts.js';
export { renderNativeSequenceView, type NativeSequenceRenderOptions, type NativeSequenceRenderResult } from './semantic/render-native-sequence.js';
export { prepareNativeSequenceViewArtifacts, type NativeSequenceArtifactOptions } from './semantic/sequence-view-artifacts.js';
export {
  NativeTimingViewIndex, describeNativeTiming,
  type NativeTimingOptions, type NativeTimingDescription, type NativeTimingEvent,
  type NativeTimingObservation, type NativeTimingExpression, type NativeTimingConstraint, type NativeTimingLiteral,
} from './semantic/native-timing.js';
export {
  projectNativeTimingView, type NativeTimingViewOptions, type NativeTimingViewProjection,
  type NativeTimingLifelineBinding, type NativeTimingSampleBinding, type NativeTimingSegmentBinding,
  type NativeTimingAnnotationBinding, type NativeTimingMessageBinding, type NativeTimingInvariantOrderFact,
} from './semantic/project-timing.js';
export {
  projectNativeTimingViews, NativeTimingWorkspaceRepository, getNativeTimingViewCapabilities,
  type NativeTimingViewSelection, type NativeTimingViewSetOptions, type NativeTimingViewSetProjection,
  type NativeTimingWorkspaceOptions,
} from './semantic/timing-workspace.js';
export { renderNativeTimingView, type NativeTimingRenderOptions, type NativeTimingRenderResult } from './semantic/render-native-timing.js';
export { prepareNativeTimingViewArtifacts, type NativeTimingArtifactOptions } from './semantic/timing-view-artifacts.js';
export {
  projectNativeStaticViews, NativeStaticWorkspaceRepository,
  type NativeStaticViewSelection, type NativeStaticWorkspaceOptions, type NativeStaticViewProjectionSet,
} from './semantic/static-workspace.js';
export {
  inspectNativeStaticWorkspace, NativeValidatedWorkspaceRepository, NativeStaticValidationError,
  type NativeStaticValidationOptions, type NativeStaticValidationSuccess, type NativeStaticValidationFailure,
  type NativeStaticValidationReport,
} from './semantic/static-validation.js';
export {
  prepareNativeStaticValidationArtifacts, getNativeStaticValidationCapabilities,
  type NativeStaticValidationManifest, type NativeStaticValidationArtifacts,
} from './semantic/static-validation-artifacts.js';
export { buildNativeUmlWorkspace, getNativeUmlAuthoringCapabilities } from './semantic/native-authoring.js';
export type * from './semantic/native-authoring-types.js';
export { reconcileNativeUmlWorkspace } from './semantic/native-authoring-reconcile.js';
export {
  compileNativeUmlText, reconcileNativeUmlText,
  type NativeUmlTextOptions, type NativeUmlTextReconciliationOptions,
} from './semantic/native-text.js';
export { authorNativeUmlRequest, type NativeUmlAuthoringRequest } from './semantic/native-authoring-request.js';
export { getNativeUmlTextCapabilities } from './semantic/native-text-capabilities.js';
export {
  exportScxml, scxmlProfiles, scxmlNamespace, inkstickScxmlNamespace, maxScxmlBytes, maxScxmlDepth,
  type ScxmlOptions, type ScxmlProfile, type ScxmlResult,
} from './export/scxml.js';
export {
  DocumentSetBuilder, documentSet, compileDocumentSet, compileDocumentSetAsync, isDocumentSetInput,
  parseDocumentSet, parseDocumentSetAsync, validateDocumentSet, validateDocumentSetAsync,
  type DocumentSetCompilation, type DocumentSetTextInput, type DocumentSetTextOptions, type DocumentSetValidation,
} from './document-sets.js';
export {
  DocumentExportPlan, planDocumentExports, iterateDocumentExports, renderDocuments,
  type DocumentExportOptions, type DocumentRenderResult, type DocumentExportDescriptor,
  type DocumentArtifact, type SourceDocumentIdentity,
} from './render/document-exports.js';
export {
  exportScxmlDocuments, iterateScxmlDocuments, type ScxmlDocumentOptions, type ScxmlDocumentResult,
  exportXmiDocuments, iterateXmiDocuments, type XmiDocumentOptions, type XmiDocumentResult,
} from './export/documents.js';
export * from './export/xmi.js';

export { parseRichText, richPlainText, RichTextError, type RichRun, type RichStyle, type RichText } from './rich-text.js';
export { parseRichDocument, richDocumentPlainText, type RichBlock, type RichDocument } from './rich-blocks.js';
export { textContentPlainText, type TextContent, type RichTextRow, type StyledTextRow } from './render/text-content.js';
export {
  svgSprite, SvgSpriteSchema, SvgSpriteError, maxSvgSpriteCharacters, maxSvgSpriteElements,
  maxSvgSpriteDepth, maxSvgSpriteText, maxSvgSpriteTotalCharacters, type SvgSprite,
} from './svg-sprites.js';
export {
  BitmapSpriteSchema, SpriteSchema, SpritesSchema, decodeSpriteData, encodeSpriteData,
  maxSpriteDimension, maxSpritePixels, maxSprites, spriteReference, spriteFootprint, spritePixelPaint,
  type BitmapSprite, type Sprite, type SpriteReference, type Sprites,
} from './sprites.js';
export {
  RasterImageSchema, InlineImageSchema, ImagesSchema, inlineImage, imageReference, imageFootprint, InlineImageError,
  maxInlineImageBytes, maxInlineImagePixels, maxInlineImages, maxInlineImageTotalBytes,
  type RasterImage, type RasterMediaType, type InlineImage, type Images, type ImageReference,
} from './images.js';
export { diagramImageUses, type ImageUse } from './display-text.js';
export {
  resolveDiagramImages, type AsyncAuthoringOptions, type AsyncImageResolver, type ImageData, type ImageRequest, type ImageResolver,
} from './image-resources.js';
export { createFileImageResolver, createWebImageResolver } from './image-resolvers.js';
export { imageToSprite, spriteSource } from './sprite-encoding.js';
export { compileQrCode, qrCodeFootprint, qrCodeReference, QrCodeError, maxQrCodeCharacters, maxQrCodeDimension,
  type QrCodeReference, type QrCodeVector } from './qrcode.js';
export { compileMath, mathFootprint, mathSpan, mathPackages, MathError, maxMathCharacters, maxMathDepth,
  type MathReference, type MathSyntax, type MathVector } from './math.js';
export { getOpenIconic, iconFootprint, iconReference, openIconicNames, type IconReference } from './open-iconic.js';
export {
  emojiAttribution, emojiCatalog, emojiCode, emojiCodes, emojiFootprint, emojiNames, emojiReference, getEmoji,
  type EmojiReference,
} from './emoji.js';

export { colorHex, normalizeColor, namedColorNames, paletteColorNames } from './colors.js';
export { parseBackgroundPaint, PaintError, parseTextColor } from './paint.js';
export { backgroundIsDark, resolveTextColor } from './render/text-color.js';
