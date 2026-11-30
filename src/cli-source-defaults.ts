import type { IncludeSource } from './preprocess/index.js';

/** PlantUML Command line, “Skinparam and pragma”. Native option maps
 * preserve the first key position and use its final value. An omitted
 * value uses the literal null spelling carried by preprocessing output.
 * https://plantuml.com/command-line */
export function cliSourceDefaults(pragmas: readonly string[] = [], skins: readonly string[] = []): IncludeSource | undefined {
  function rows(command: string, values: readonly string[]) {
    const fields = new Map<string, string>();
    for (const row of values) {
      if (row.length > 200_000 || /[\r\n\0]/.test(row))
        throw new Error(`${command} requires one bounded source row. Use --config for multiline source.`);
      const equals = row.indexOf('=');
      fields.set(equals < 0 ? row : row.slice(0, equals), equals < 0 ? 'null' : row.slice(equals + 1));
    }
    return [...fields].map(([key,value]) => `${command} ${key} ${value}`);
  }
  const source = [...rows('!pragma', pragmas), ...rows('skinparamlocked', skins)].join('\n');
  return source ? { id: '<command-line>', source } : undefined;
}
