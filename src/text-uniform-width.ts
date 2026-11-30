import { withSourceContext,type Diagnostic,type SourceLocation } from './diagnostics.js';
import type { DiagramNode } from './model.js';
import type { SourceMap } from './text-source.js';
import { takesUniformWidth } from './classifier-symbols.js';

export const flatUniformWidth = /^skinparam(?:locked)?\s+(class)?sameclasswidth(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const path = 'layoutOptions.uniformClassifierWidth';

/** PlantUML “Layout Engines and Options”, sameClassWidth. Only the final
 * unqualified global setting affects type classifiers in MIT 1.2026.8.
 * The quoted spelling is an inactive value and reports the native fallback.
 * https://plantuml.com/layout-engines */
export class TextUniformWidth {
  private active?: { value:string; location:SourceLocation };
  private readonly scoped: SourceLocation[] = [];

  add(value: string, location: SourceLocation, scoped: boolean): void {
    if (scoped) this.scoped.push(location);
    else this.active = {value,location};
  }

  finish(nodes: readonly DiagramNode[] | undefined, lines: readonly string[], map: SourceMap, diagnostics: Diagnostic[]): boolean | undefined {
    const warn = (message:string, hint:string,location:SourceLocation, diagnosticPath='$') => diagnostics.push(withSourceContext({
      severity:'warning',code:'text-style-noop',path:diagnosticPath,message,hint,location,
    },lines));
    for (const location of this.scoped) warn('Qualified or nested sameClassWidth has no native effect.',
      'Use the global skinparam sameClassWidth true setting.',location);
    if (!this.active) return undefined;
    const {value,location} = this.active;
    if (!nodes?.some(takesUniformWidth)) {
      warn('sameClassWidth has no native effect without boxed type classifiers.',
        'Use Class source or canonical layoutOptions.uniformClassifierWidth for type-classifier boxes; instances keep independent widths.',location);
      return undefined;
    }
    map[path] = location;
    if (!/^(true|false)$/i.test(value)) warn('sameClassWidth uses the native false fallback.',
      'Use unquoted true or false.',location,path);
    return value.toLowerCase() === 'true';
  }
}
