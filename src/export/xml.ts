/** Deterministic XML 1.0 output shared by semantic exporters. */
export class XmlWriter {
  private readonly lines: string[] = [];
  private bytes = 0;
  constructor(
    private readonly options: {
      format: string;
      maxBytes: number;
      maxDepth: number;
      invalid: (path: string) => never;
    },
  ) {}
  escape(value: string, path: string): string {
    for (const c of value) {
      const code = c.codePointAt(0)!;
      if (
        ![9, 10, 13].includes(code) &&
        (code < 32 || (code >= 0xd800 && code <= 0xdfff) || code === 0xfffe || code === 0xffff)
      )
        this.options.invalid(path);
    }
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
      .replace(/\n/g, '&#10;')
      .replace(/\r/g, '&#13;')
      .replace(/\t/g, '&#9;');
  }
  attributes(values: Record<string, string | undefined>, path: string): string {
    return Object.entries(values)
      .filter((entry): entry is [string, string] => entry[1] !== undefined)
      .map(([key, value]) => ` ${key}="${this.escape(value, path)}"`)
      .join('');
  }
  emit(depth: number, line: string): void {
    if (depth > this.options.maxDepth)
      throw new RangeError(`${this.options.format} nesting exceeds ${this.options.maxDepth} levels.`);
    const value = '  '.repeat(depth) + line + '\n';
    this.bytes += Buffer.byteLength(value);
    if (this.bytes > this.options.maxBytes)
      throw new RangeError(
        `${this.options.format} exports are limited to ${this.options.maxBytes} UTF-8 bytes.`,
      );
    this.lines.push(value);
  }
  toString(): string {
    return this.lines.join('');
  }
}
