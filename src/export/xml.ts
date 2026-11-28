interface XmlWriterOptions {
  readonly format: string;
  readonly maxBytes: number;
  readonly maxDepth: number;
  readonly invalid: (path: string) => never;
}

/** Deterministic XML 1.0 output with physical UTF-8 and nesting limits. */
export class XmlWriter {
  readonly #lines: string[] = [];
  #bytes = 0;

  constructor(private readonly options: XmlWriterOptions) {}

  escape(value: string, path: string): string {
    for (const character of value) {
      const code = character.codePointAt(0)!;
      const control = code < 32 && code !== 9 && code !== 10 && code !== 13;
      const surrogate = code >= 0xd800 && code <= 0xdfff;
      if (control || surrogate || code === 0xfffe || code === 0xffff) this.options.invalid(path);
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
      .map(([name, value]) => ` ${name}="${this.escape(value, path)}"`)
      .join('');
  }

  emit(depth: number, line: string): void {
    const { format, maxBytes, maxDepth } = this.options;
    if (depth > maxDepth) throw new RangeError(`${format} nesting exceeds ${maxDepth} levels.`);
    const value = '  '.repeat(depth) + line + '\n';
    this.#bytes += Buffer.byteLength(value);
    if (this.#bytes > maxBytes) throw new RangeError(`${format} exports are limited to ${maxBytes} UTF-8 bytes.`);
    this.#lines.push(value);
  }

  toString(): string {
    return this.#lines.join('');
  }
}
