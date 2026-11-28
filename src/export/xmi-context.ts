import type { Diagnostic } from '../diagnostics.js';
import type { Diagram } from '../model.js';
import type { XmlWriter } from './xml.js';
import type { XmiDialect, XmiOptions } from './xmi-types.js';

/** Data and XML services shared by semantic serializers. */
export interface XmiContext<M extends Diagram = Diagram> {
  model: M;
  dialect: XmiDialect;
  options: XmiOptions;
  source?: string;
  writer: XmlWriter;
  diagnose(code: string, path: string, message: string, hint: string, severity?: Diagnostic['severity']): void;
  plain(value: string): string;
  attrs(values: Record<string, string | undefined>, path: string): string;
  emit(depth: number, line: string): void;
}
