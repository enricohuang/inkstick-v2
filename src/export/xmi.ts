import { GraphBuilder, SequenceBuilder, TimingBuilder } from '../builder.js';
import { validate, validateSource } from '../compile.js';
import { DiagramError, type Diagnostic } from '../diagnostics.js';
import type { GraphDiagram, SequenceDiagram } from '../model.js';
import { XmlWriter } from './xml.js';
import { serializeStructuralXmi } from './xmi-structural.js';
import { serializeStateXmi } from './xmi-state.js';
import { serializeSequenceXmi } from './xmi-sequence.js';
import { serializeClassXmi } from './xmi-class.js';
import type { XmiContext } from './xmi-context.js';
import {
  maxXmiBytes, maxXmiDepth, xmiDialects, structuralXmiFamilies, type ClassXmiResult, type ObjectXmiResult, type SequenceXmiResult, type StateXmiResult, type GraphXmiResult, type StructuralXmiFamily, type StructuralXmiResult, type XmiOptions, type XmiResult,
} from './xmi-types.js';

export * from './xmi-types.js';

export function exportXmi(input: GraphDiagram & { type: 'class' }, options?: XmiOptions): ClassXmiResult;
export function exportXmi(input: GraphDiagram & { type: 'object' }, options?: XmiOptions): ObjectXmiResult;
export function exportXmi(input: GraphDiagram & { type: 'state' }, options?: XmiOptions): StateXmiResult;
export function exportXmi(input: GraphDiagram & { type: StructuralXmiFamily }, options?: XmiOptions): StructuralXmiResult;
export function exportXmi(input: GraphBuilder | GraphDiagram, options?: XmiOptions): GraphXmiResult;
export function exportXmi(input: SequenceBuilder | SequenceDiagram, options?: XmiOptions): SequenceXmiResult;
export function exportXmi(input: unknown, options?: XmiOptions): XmiResult;
/** Project the validated drawing model to its selected XMI carrier. */
export function exportXmi(input: unknown, options: XmiOptions = {}): XmiResult {
  const dialect = options.dialect ?? 'star';
  if (!xmiDialects.includes(dialect)) throw new RangeError('XMI dialect must be standard, star, argo or script.');
  if (options.metadata !== undefined && typeof options.metadata !== 'boolean')
    throw new RangeError('XMI metadata must be a boolean.');

  const source = typeof input === 'string' ? validateSource(input) : undefined;
  const checked = source?.result ?? validate(input instanceof GraphBuilder ||
    input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input);
  if (!checked.ok || !checked.diagram) throw new DiagramError(checked.diagnostics);

  const model = checked.diagram;
  const warnings: Diagnostic[] = [];
  const withWarnings = (extra: Diagnostic[]) => [
    ...checked.diagnostics, ...(source ? source.locate(extra) : extra),
  ];
  const diagnose: XmiContext['diagnose'] = (code, path, message, hint, severity = 'warning') => {
    const diagnostic = { severity, code, path, message, hint };
    if (severity === 'error') throw new DiagramError(withWarnings([diagnostic]));
    warnings.push(diagnostic);
  };
  const structural = (structuralXmiFamilies as readonly string[]).includes(model.type);
  if ('nodes' in model && model.diagnosticView) diagnose('xmi-diagnostic-view', 'diagnosticView',
    'A live installation report has no UML elements for semantic XMI export.', 'Use a visual export for the report.', 'error');
  if (model.type !== 'class' && model.type !== 'object' && model.type !== 'sequence' && model.type !== 'state' && !structural)
    diagnose('xmi-family', 'type', 'XMI exports require class, object, sequence, state, component, package, deployment or use-case diagrams.',
      'Select a supported document; other families and full typed repositories remain export work.', 'error');
  if (model.type === 'class' && model.edges.some(edge => edge.implementationBinding))
    diagnose('xmi-implementation-family', 'type', 'Explicit implementation bindings require the structural XMI serializer.',
      'Export this resolved model as component or deployment; the class carrier cannot silently discard its bindings.', 'error');

  const writer = new XmlWriter({
    format: 'XMI', maxBytes: maxXmiBytes, maxDepth: maxXmiDepth,
    invalid: path => {
      diagnose('xmi-xml-character', path, 'This value contains a character forbidden by XML 1.0.',
        'Remove the control or unpaired surrogate before exporting XML.', 'error');
      throw new Error('Unreachable XML character failure.');
    },
  });
  const context: XmiContext = {
    model, dialect, options, writer, diagnose,
    ...(typeof input === 'string' && { source: input }),
    plain: value => value,
    attrs: (values, path) => writer.attributes(values, path),
    emit: (depth, line) => writer.emit(depth, line),
  };
  const result = model.type === 'sequence' ? serializeSequenceXmi({ ...context, model })
    : model.type === 'state' ? serializeStateXmi({ ...context, model })
      : structural ? serializeStructuralXmi({ ...context, model: model as GraphDiagram })
        : serializeClassXmi({ ...context, model: model as GraphDiagram });
  return {
    ...result, xml: writer.toString(), format: 'xmi', mimeType: 'application/vnd.xmi+xml',
    dialect, diagnostics: withWarnings(warnings),
  };
}
