import { normalizeColor } from './colors.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { ExportOptions, ExportScale } from './model.js';
import type { SourceMap } from './text-source.js';

const decimal = '(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
const scalar = new RegExp('^(' + decimal + ')(?:\\s*/\\s*(' + decimal + '))?$');
const fit = new RegExp('^(?:(max)\\s+)?(' + decimal + ')(?:\\s+(width|height)|\\s*[x*]\\s*(' + decimal + '))$', 'id');
const dpi = /^skinparam\s+dpi(?:\s+(.*))?$/id;
const pageStyle = /^skinparam\s+(pageMargin|pageExternalColor|pageBorderColor)(?:\s+(.*))?$/id;
const pageFields = { pagemargin: 'margin', pageexternalcolor: 'externalColor', pagebordercolor: 'borderColor' } as const;
type PageField = typeof pageFields[keyof typeof pageFields];

function scaleArgument(text: string): string | undefined {
  const command = /^scale(?:\s+(.*))?$/i.exec(text);
  if (!command) return undefined;
  const value = command[1]?.trim() ?? '';
  if ((/^[-.<>/\\\[(]/.test(value) && !/^\.\d/.test(value)) || /\s+as\s+/i.test(value)) return undefined;
  return value;
}

function gridArgument(text: string): string | undefined {
  const match = /^page(?:\s+(.*))?$/i.exec(text);
  if (!match) return undefined;
  const value = match[1]?.trim() ?? '';
  return /^[-.<>/\\\[(]/.test(value) ? undefined : value;
}

export function isExportSizingDirective(text: string): boolean {
  return dpi.test(text) || pageStyle.test(text) || scaleArgument(text) !== undefined || gridArgument(text) !== undefined;
}

/** Original parser for PlantUML Common commands, “Zoom or Scale”.
 * https://plantuml.com/commons
 * Each family performs literal-body and relationship recognition first.
 * The last diagram-scope declaration supplies the value and its origin. */
export class TextExportSizing {
  readonly diagnostics: Diagnostic[] = [];
  readonly #options: ExportOptions = {};
  #density?: { value: string; location: SourceLocation };
  readonly #pageStyles = new Map<PageField, { name: string; value: string; location: SourceLocation }>();

  constructor(
    private readonly lines: readonly string[], private readonly sourceMap: SourceMap,
    private readonly sequence = false,
  ) {}

  read(text: string, start: SourceLocation): boolean {
    const density = dpi.exec(text);
    if (density) {
      this.#density = { value: density[1] ?? '', location: { ...start, column: start.column + (density.indices![1]?.[0] ?? text.length) } };
      return true;
    }
    const paint = pageStyle.exec(text);
    if (paint) {
      const name = paint[1]!, field = pageFields[name.toLowerCase() as keyof typeof pageFields];
      this.#pageStyles.set(field, {
        name, value: paint[2] ?? '', location: { ...start, column: start.column + (paint.indices![2]?.[0] ?? text.length) },
      });
      return true;
    }
    const grid = gridArgument(text);
    if (grid !== undefined) {
      this.readGrid(text, grid, start);
      return true;
    }
    const value = scaleArgument(text);
    if (value === undefined) return false;
    const location = { ...start, column: start.column + (value ? text.indexOf(value, 'scale'.length) : 0) };
    const hint = 'Use scale 1.5, scale 2/3, scale 200 width, scale 200 height, scale 200*100, or scale max 300*200.';
    const factor = scalar.exec(value);
    const dimensions = fit.exec(value);
    let scale: ExportScale | undefined;
    if (factor) {
      const numerator = Number(factor[1]), denominator = Number(factor[2] ?? 1);
      const parsed = numerator / denominator;
      if (numerator <= 0 || denominator <= 0)
        this.report('error', 'text-syntax', location, 'Malformed output scale command.', hint);
      else if (!Number.isFinite(parsed) || parsed <= 0)
        this.report('error', 'text-unsupported', location, 'This scale factor is outside the finite numeric range.',
          'Use a finite positive decimal or fraction.');
      else {
        scale = Math.min(4, parsed);
        if (parsed > 4) this.report('warning', 'text-scale-clamped', location,
          'Native scale enlargement is capped at 4×.',
          'Use canonical JSON/builder scale for a larger factor, or set DPI separately.');
      }
    } else if (dimensions) {
      const primary = Number(dimensions[2]), secondary = dimensions[4] === undefined ? undefined : Number(dimensions[4]);
      const field = dimensions[3]?.toLowerCase() === 'height' ? 'height' : 'width';
      if (!Number.isFinite(primary) || (secondary !== undefined && !Number.isFinite(secondary)))
        this.report('error', 'text-unsupported', location, 'These fit dimensions are outside the finite numeric range.',
          'Use finite positive width/height limits.');
      else if (primary === 0 || secondary === 0)
        this.report('warning', 'text-scale-reset', location, 'A zero native fit dimension restores the default scale.',
          'Use positive width/height limits or a positive factor.');
      else scale = {
        [field]: primary, ...(secondary !== undefined && { height: secondary }),
        ...(dimensions[1] && { maxFactor: 1 }),
      };
    } else this.report('error', 'text-syntax', location, 'Malformed output scale command.', hint);

    const key = 'exportOptions.scale';
    for (const path of Object.keys(this.sourceMap)) {
      if (path === key || path.startsWith(key + '.')) delete this.sourceMap[path];
    }
    if (scale === undefined) delete this.#options.scale;
    else {
      this.#options.scale = scale;
      this.sourceMap[key] = location;
      if (typeof scale === 'object' && dimensions) {
        const field = dimensions[3]?.toLowerCase() === 'height' ? 'height' : 'width';
        this.sourceMap[key + '.' + field] = { ...location, column: location.column + dimensions.indices![2]![0] };
        if (dimensions.indices![4]) this.sourceMap[key + '.height'] = {
          ...location, column: location.column + dimensions.indices![4]![0],
        };
        if (dimensions[1]) this.sourceMap[key + '.maxFactor'] = location;
      }
    }
    return true;
  }

  /** PlantUML Class, “Splitting large files”.
   * https://plantuml.com/class-diagram
   * Canonical grids may tile any measured family. Compact Sequence uses
   * logical page-break events and treats this physical command as a no-op. */
  private readGrid(text: string, value: string, start: SourceLocation) {
    const location = { ...start, column: start.column + (value ? text.indexOf(value, 'page'.length) : 0) };
    const grid = /^(\d+)\s*[xX]\s*(\d+)$/d.exec(value);
    const columns = Number(grid?.[1]), rows = Number(grid?.[2]);
    if (!grid || columns < 1 || rows < 1 || columns > 2147483647 || rows > 2147483647) {
      this.report('error', 'text-syntax', location, 'Malformed page grid.',
        'Use page COLUMNSxROWS with positive whole numbers through 2147483647, for example page 2x3.');
      return;
    }
    if (this.sequence) {
      this.report('warning', 'text-style-noop', location, 'A native sequence ignores the page grid.',
        'Sequence newpage uses logical interaction breaks. Canonical exportOptions.pages can explicitly tile any Inkstick scene.', 'exportOptions.pages');
      return;
    }
    const key = 'exportOptions.pages';
    this.#options.pages = { columns, rows };
    this.sourceMap[key] = location;
    this.sourceMap[key + '.columns'] = { ...location, column: location.column + grid.indices![1]![0] };
    this.sourceMap[key + '.rows'] = { ...location, column: location.column + grid.indices![2]![0] };
  }

  private applyPageStyles() {
    const grid = this.#options.pages;
    for (const [field, { name, value, location }] of this.#pageStyles) {
      const path = 'exportOptions.pages.' + field;
      if (!this.sequence && field === 'margin' && /^\d+$/.test(value) && Number(value) > 2147483647) {
        this.report('error', 'text-unsupported', location, 'Page margin exceeds the native signed 32-bit integer range.',
          'Use a nonnegative whole-number page margin through 2147483647; overflowing native values fail during raster rendering.');
      } else if (!grid) {
        this.report('warning', 'text-style-noop', location, `${name} has no native effect without an active non-sequence page grid.`,
          'Use page COLUMNSxROWS in graph/activity/timing source, or canonical exportOptions.pages.', 'exportOptions.pages');
      } else if (field === 'margin') {
        if (/^\d+$/.test(value)) {
          grid.margin = Number(value);
          this.sourceMap[path] = location;
        } else this.report('warning', 'text-style-noop', location, `${name} ${value.slice(0, 80)} uses the native zero fallback.`,
          'Use a positive whole number for a fixed physical margin. JSON also accepts finite fractional margins.', path);
      } else {
        const color = normalizeColor(value);
        grid[field] = color ?? 'white';
        this.sourceMap[path] = location;
        if (color === undefined) this.report('warning', 'text-style-noop', location,
          `${name} ${value.slice(0, 80)} uses the native white color fallback.`,
          'Use a literal named/hex color or transparent. A declared border still reserves a one-pixel frame.', path);
      }
    }
  }

  finish(): ExportOptions | undefined {
    if (this.#density) {
      const { value, location } = this.#density;
      const numeric = /^\d+$/.test(value) ? Number(value) : 0;
      if (numeric > 2147483647) this.report('error', 'text-unsupported', location,
        'DPI exceeds the native signed 32-bit integer range.',
        'Use a positive whole-number DPI through 2147483647. Native integer overflow fails during rendering; earlier values may be replaced by a later global declaration.');
      else if (numeric > 0) {
        this.#options.dpi = numeric;
        this.sourceMap['exportOptions.dpi'] = location;
      } else this.report('warning', 'text-style-noop', location, `dpi ${value.slice(0, 80)} uses the native default fallback.`,
        'Use a positive whole-number DPI; 96 is the default. JSON also accepts a positive finite fractional DPI.', 'exportOptions.dpi');
    }
    this.applyPageStyles();
    return Object.keys(this.#options).length ? this.#options : undefined;
  }

  private report(
    severity: Diagnostic['severity'], code: string, location: SourceLocation, message: string, hint: string,
    path = severity === 'error' ? '$' : 'exportOptions.scale',
  ) {
    this.diagnostics.push(withSourceContext({ severity, code, path, message, hint, location }, this.lines));
  }
}
