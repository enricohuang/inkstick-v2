import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { GraphLayoutOptions } from './model.js';
import type { SourceMap } from './text-source.js';

export const flatSpacing = /^skinparam(?:locked)?\s+(nodesep|ranksep)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const fields = { nodesep: 'nodeSpacing', ranksep: 'rankSpacing' } as const;
type Setting = keyof typeof fields;

export function isGraphSpacing(name: string): name is Setting {
  return Object.hasOwn(fields, name);
}

interface Declaration { name: Setting; value: string; location: SourceLocation; qualified: boolean }

/** PlantUML Color “PlantUML colors” demonstrates the two skin parameters.
 * Pinned MIT 1.2026.8 reads the last unqualified value at graph layout
 * time. An earlier overwritten overflow therefore never reaches layout.
 * https://plantuml.com/color#plantuml-colors */
export class TextGraphSpacing {
  readonly #declarations: Declaration[] = [];

  add(name: Setting, value: string, location: SourceLocation, qualified: boolean): void {
    this.#declarations.push({ name, value, location, qualified });
  }

  finish(active: boolean, lines: readonly string[], sourceMap: SourceMap, diagnostics: Diagnostic[]):
    { options?: GraphLayoutOptions; error?: Diagnostic } {
    const latest = new Map<Setting, Declaration>();
    const options: GraphLayoutOptions = {};
    const notice = (severity: Diagnostic['severity'], code: string, declaration: Declaration,
      path: string, message: string, hint: string) => withSourceContext({
      severity, code, path, message, hint, location: declaration.location,
    }, lines);
    for (const item of this.#declarations) {
      if (!active || item.qualified) {
        diagnostics.push(notice('warning', 'text-style-noop', item, '$',
          !active ? `${item.name} has no native effect in this diagram family.` : `Qualified ${item.name} has no native effect.`,
          'Use global graph source or canonical graph layoutOptions.'));
      } else latest.set(item.name, item);
    }
    for (const item of latest.values()) {
      const path = `layoutOptions.${fields[item.name]}`;
      const numeric = /^\d+$/.test(item.value) ? Number(item.value) : 0;
      if (numeric > 2147483647) return { error: notice('error', 'text-unsupported', item, '$',
        `Graph spacing ${item.name} overflows the native integer range.`,
        'Supply a whole number from 1 through 2147483647, or 0 for the default.') };
      if (numeric > 0) {
        options[fields[item.name]] = numeric;
        sourceMap[path] = item.location;
      } else {
        diagnostics.push(notice('warning', 'text-style-noop', item, path,
          `${item.name} ${item.value.slice(0, 80)} uses the native default fallback.`,
          'Use a positive whole number for an explicit gap. Canonical graph spacing also accepts zero and fractions.'));
      }
    }
    return Object.keys(options).length ? { options } : {};
  }
}
