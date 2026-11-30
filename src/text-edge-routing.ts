import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { GraphLayoutOptions } from './model.js';
import type { SourceMap } from './text-source.js';

/** PlantUML “Layout Engines and Options”, linetype. The structural
 * reader takes its final global value. Native unrecognized values pick
 * curved connectors, including spellings with extra words or quotes.
 * https://plantuml.com/layout-engines */
export class TextEdgeRouting {
  private readonly settings: { value: string; at: SourceLocation }[] = [];

  add(value: string, at: SourceLocation): void {
    this.settings.push({ value, at });
  }

  finish(active: boolean, lines: readonly string[], map: SourceMap, diagnostics: Diagnostic[]): GraphLayoutOptions['edgeRouting'] {
    if (!active) {
      for (const { at } of this.settings) diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-style-noop', path: '$', location: at,
        message: 'linetype has no native effect in this diagram family.',
        hint: 'Use structural source or canonical graph layoutOptions for connector routing.',
      }, lines));
      return;
    }
    const setting = this.settings.at(-1);
    if (!setting) return;
    const path = 'layoutOptions.edgeRouting';
    map[path] = setting.at;
    const value = setting.value.toLowerCase();
    if (value === 'ortho') return 'orthogonal';
    if (value === 'polyline') return 'polyline';
    diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-style-noop', path, location: setting.at,
      message: `linetype ${setting.value.slice(0, 80)} selects the native curved fallback.`,
      hint: 'Use ortho for right-angle routes or polyline for straight segments. Canonical graphs also accept spline.',
    }, lines));
    return 'spline';
  }
}
