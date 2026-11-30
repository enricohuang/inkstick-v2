import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { GraphLayoutEngine } from './layout-engines.js';
import type { SourceMap } from './text-source.js';

const layoutPragma = /^!pragma\s+layout(?:\s+(.*))?$/i;
const oldGraphviz = /^!pragma\s+graphviz_dot(?:\s|$)/i;
const names = new Map<string, GraphLayoutEngine>([['elk','elk'],['smetana','smetana'],['vizjs','graphviz']]);

interface Declaration { name: string; location: SourceLocation }

export function layoutDirectiveOnly(lines: readonly string[]): boolean {
  if (!lines.some(line => /^@startuml(?:\s|$)/i.test(line.trim()))) return false;
  const statements = lines.map(line => line.trim()).filter(line => line && !line.startsWith("'") &&
    !/^@(?:startuml(?:\s+.*)?|enduml)$/i.test(line));
  return statements.some(line => names.has(layoutPragma.exec(line)?.[1]?.trim().toLowerCase() ?? '')) &&
    statements.every(line => layoutPragma.test(line) || oldGraphviz.test(line));
}

/** PlantUML “Layout Engines and Options”, “Eclipse Layout Kernel” and
 * “Running Graphviz in Javascript”. Requests accumulate in the source.
 * MIT 1.2026.8 chooses ELK, then Smetana, then VizJs in either order.
 * https://plantuml.com/layout-engines
 * https://plantuml.com/elk
 * https://plantuml.com/vizjs */
export class TextLayoutEngine {
  private readonly declarations: Declaration[] = [];

  read(statement: string, location: SourceLocation): true | Diagnostic | undefined {
    const issue = (message: string, hint: string): Diagnostic =>
      ({ severity: 'error', code: 'text-syntax', path: '$', location, message, hint });
    if (oldGraphviz.test(statement)) return issue('graphviz_dot is no longer a supported pragma name.',
      'Use !pragma layout vizjs to select Graphviz, or !pragma layout elk.');
    const setting = layoutPragma.exec(statement);
    if (!setting) return undefined;
    const name = setting[1]?.trim();
    if (!name) return issue('A layout pragma needs an engine name.',
      'Use !pragma layout elk. Canonical graph layoutOptions.engine also accepts graphviz.');
    this.declarations.push({ name, location });
    return true;
  }

  finish(active: boolean, lines: readonly string[], map: SourceMap, diagnostics: Diagnostic[]): GraphLayoutEngine | undefined {
    const candidates = new Map<GraphLayoutEngine, SourceLocation>();
    for (const declaration of this.declarations) {
      const engine = names.get(declaration.name.toLowerCase());
      if (active && engine) {
        if (!candidates.has(engine)) candidates.set(engine, declaration.location);
        continue;
      }
      diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-pragma-noop', path: '$', location: declaration.location,
        message: active ? `Layout name ${declaration.name} has no native selection effect.`
          : 'Structural layout selection has no native effect in this diagram dialect.',
        hint: active ? 'Use !pragma layout elk, or canonical graph layoutOptions.engine.'
          : 'Sequence, timing and modern activity retain their own layout. JSON graph views choose their engine explicitly.',
      }, lines));
    }
    const engine = (['elk','smetana','graphviz'] as const).find(candidate => candidates.has(candidate));
    if (engine) map['layoutOptions.engine'] = candidates.get(engine)!;
    return engine;
  }
}
