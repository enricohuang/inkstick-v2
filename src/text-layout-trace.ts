import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { GraphLayoutEngine } from './layout-engines.js';
import type { SourceMap } from './text-source.js';

const tracing = /^!pragma\s+svek_trace(?:\s+(.*))?$/i;

/** PlantUML “Layout Engines and Options” documents intermediate DOT and
 * SVG debugging. Pinned MIT 1.2026.8 uses the final directive. Bare, on,
 * and true enable it for structural layouts that use the Svek switch.
 * https://plantuml.com/layout-engines */
export class TextLayoutTrace {
  private latest?: {value?: string; location: SourceLocation};

  read(statement: string, location: SourceLocation): boolean {
    const setting = tracing.exec(statement);
    if (!setting) return false;
    this.latest = {value:setting[1]?.trim().toLowerCase() || undefined,location};
    return true;
  }

  finish(structural: boolean, engine: GraphLayoutEngine | undefined, lines: readonly string[],
    sourceMap: SourceMap, diagnostics: Diagnostic[]): boolean | undefined {
    if (!this.latest) return undefined;
    const {value,location} = this.latest;
    const active = structural && engine !== 'elk' && engine !== 'smetana';
    if (!active || value && !['on','true','off','false'].includes(value)) {
      diagnostics.push(withSourceContext({severity:'warning',code:'text-pragma-noop',path:'$',location,
        message: active ? 'This svek_trace value disables native tracing.'
          : 'svek_trace has no native effect in this diagram dialect or explicit native ELK/Smetana layout.',
        hint: 'Use !pragma svek_trace on for structural source, or canonical exportOptions.layoutTrace for any Inkstick layout.',
      },lines));
    }
    if (!active) return undefined;
    sourceMap['exportOptions.layoutTrace'] = location;
    return value === undefined || value === 'on' || value === 'true';
  }
}
