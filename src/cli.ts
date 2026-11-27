#!/usr/bin/env node
import { readFile, mkdir, stat, writeFile, chmod } from 'node:fs/promises';
import { dirname, extname } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { DiagramError, DiagramSchema, formatDiagnostic, render, validate } from './index.js';
import { encodeSvgExport } from './render/export-format.js';

const usage = `Inkstick — declarative UML diagrams

  inkstick validate <file.json|file.ink|file.puml|-> [--json]
  inkstick schema [-o schema.json]
  inkstick compile <file.json|file.ink|file.puml|-> [-o model.json]
  inkstick render <file.json|file.ink|file.puml|-> [-o file.svg|file.png] [--format svg|png] [--scale NUMBER] [--renderer inkstick|excalidraw]
`;

async function readSource(input: string): Promise<unknown> {
  const extension = extname(input).toLowerCase();
  const chunks: Buffer[] = [];
  if (input === '-') {
    for await (const chunk of process.stdin) chunks.push(chunk);
  }
  const source = input === '-' ? Buffer.concat(chunks).toString('utf8') : await readFile(input, 'utf8');
  const json = extension === '.json' || (!['.ink', '.puml', '.uml'].includes(extension) && /^[\s\uFEFF]*[\[{]/.test(source));
  if (!json) return source;
  try {
    return JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`Invalid JSON in ${input === '-' ? '<stdin>' : input}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Validate and generate everything before opening a destination file. */
async function writeOutput(data: string | Uint8Array, file: string | undefined, overwrite: boolean): Promise<void> {
  if (file === undefined) {
    process.stdout.write(data);
    return;
  }
  await mkdir(dirname(file), { recursive: true });
  const info = await stat(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  const mode = info?.mode ?? 0;
  const readOnly = info?.isFile() && (mode & 0o222) === 0;
  if (readOnly && !overwrite) throw new Error(`Output is read-only: ${file}. Use --overwrite to replace it.`);
  if (readOnly) await chmod(file, mode | 0o200);
  try {
    await writeFile(file, data);
  } finally {
    if (readOnly) await chmod(file, mode);
  }
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      json: { type: 'boolean' },
      output: { type: 'string', short: 'o' },
      format: { type: 'string' },
      scale: { type: 'string' },
      renderer: { type: 'string' },
      overwrite: { type: 'boolean', default: false },
    },
  });

  const [command, input] = positionals;
  if (values.help || command === undefined || command === 'help') {
    process.stdout.write(usage);
    return;
  }
  if (command === 'schema') {
    if (positionals.length !== 1) throw new Error('schema takes no input file.');
    const schema = z.toJSONSchema(DiagramSchema, { target: 'draft-2020-12', io: 'input' });
    await writeOutput(JSON.stringify(schema, null, 2) + '\n', values.output, values.overwrite);
    return;
  }
  if (!input || positionals.length !== 2 || !['compile', 'render', 'validate'].includes(command)) {
    throw new Error('Use inkstick validate, compile or render with one input file. See --help.');
  }
  if (values.renderer !== undefined && values.renderer !== 'inkstick' && values.renderer !== 'excalidraw') {
    throw new Error(`Unknown renderer "${values.renderer}". Use inkstick or excalidraw.`);
  }
  if (command !== 'render' && (values.format !== undefined || values.renderer !== undefined || values.scale !== undefined)) {
    throw new Error('The --format, --renderer and --scale flags apply to render.');
  }

  if (values.json && command !== 'validate') throw new Error('The --json option applies to validate.');
  const source = await readSource(input);
  if (command === 'validate') {
    const { ok, diagnostics } = validate(source);
    if (values.json) process.stdout.write(JSON.stringify({ ok, diagnostics }, null, 2) + '\n');
    else if (ok) process.stdout.write('Valid diagram\n');
    else for (const diagnostic of diagnostics) process.stderr.write(formatDiagnostic(diagnostic) + '\n');
    if (!ok) process.exitCode = 1;
    return;
  }
  const { ok, diagram: model, diagnostics } = validate(source);
  const located = diagnostics.map(diagnostic => ({
    ...diagnostic,
    ...(diagnostic.location && { location: {
      ...diagnostic.location, file: input === '-' ? '<stdin>' : input,
    } }),
  }));
  if (!ok || !model) throw new DiagramError(located);
  for (const diagnostic of located) process.stderr.write(formatDiagnostic(diagnostic) + '\n');

  if (command === 'compile') {
    await writeOutput(JSON.stringify(model, null, 2) + '\n', values.output, values.overwrite);
    return;
  }
  const format = values.format ?? (values.output ? extname(values.output).slice(1) : 'svg');
  if (format !== 'svg' && format !== 'png') throw new Error('Output format must be svg or png.');
  const defaultOutput = input === '-' ? undefined : input.replace(/\.[^./\\]+$/, '') + `.${format}`;
  const output = values.output ?? defaultOutput;
  const image = await render(model, { renderer: values.renderer });
  const scale = values.scale === undefined ? 1 : Number(values.scale);
  const { data, width, height } = encodeSvgExport(image.svg, format, scale);
  await writeOutput(data, output, values.overwrite);
  if (output) process.stderr.write(`Rendered ${width} × ${height} → ${output}\n`);
}

await main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
