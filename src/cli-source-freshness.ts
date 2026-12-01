import { readFile, stat } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { extractDiagramMetadata, maxImageBytes, withSvgMetadata } from './image-metadata.js';
import type { Diagram, DocumentSet } from './model.js';
import { planFreshExports } from './freshness-plan.js';
import { render, renderPageFromResult, type RenderResult } from './render.js';
import type { DocumentExportOptions } from './render/document-exports.js';
import { encodeSvgExport } from './render/export-format.js';
import { checkRenderFingerprint, createRenderFingerprint, withRenderFingerprint } from './source-freshness.js';
import type { RenderFingerprint } from './render-fingerprint.js';
import type { Diagnostic } from './diagnostics.js';

interface FreshFileOptions extends DocumentExportOptions {
  format: 'svg' | 'png';
  scale: number;
  path?: string;
  outputDirectory?: string;
  collection: boolean;
  explicitOutput: boolean;
  stdoutMultiplex?: boolean;
}

async function existingFresh(target: string, fingerprint: RenderFingerprint): Promise<boolean> {
  try {
    const info = await stat(target);
    return info.isFile() && info.size <= maxImageBytes && checkRenderFingerprint(await readFile(target), fingerprint).fresh;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return false;
  }
}

/** Resolve every selected target before drawing it. A hit preserves the old file.
 * The caller supplies checked, already-expanded models. */
export async function renderFreshFiles(
  documents: DocumentSet,
  options: FreshFileOptions,
  write: (data: string | Uint8Array, path?: string) => Promise<void>,
  diagnostic: (value: Diagnostic) => void,
  report: (message: string) => void,
): Promise<void> {
  const { path, collection, explicitOutput, format, scale } = options;
  const outputDirectory = options.outputDirectory ?? (path ? dirname(path) : undefined);
  const plan = planFreshExports(documents, {
    ...options,
    baseName: path ? basename(path, extname(path)) : options.baseName ?? 'diagram',
    overrideNames: collection ? explicitOutput : true,
  }, collection);
  if (plan.count > 1 && options.page === undefined && outputDirectory === undefined && !options.stdoutMultiplex)
    throw new Error('Multiple document/page outputs need -o PATH or --output-dir PATH; select one page or --pages whole for stdout.');

  let measured: RenderResult | undefined;
  let lastModel: Diagram | undefined;
  for (const { sourceDocument, artifact, page } of plan.descriptors()) {
    const direct = path !== undefined &&
      ((!collection && (options.page !== undefined || artifact.number === 1)) || (options.page !== undefined && explicitOutput));
    const target = direct ? resolve(path!) : outputDirectory === undefined ? undefined : resolve(outputDirectory, artifact.fileName);
    if (target && outputDirectory !== undefined && !direct) {
      const inside = relative(resolve(outputDirectory), target);
      if (!inside || inside === '..' || inside.startsWith('../') || inside.startsWith('..\\') || isAbsolute(inside))
        throw new Error('Document output name must remain inside its output directory.');
    }
    const model = plan.entry(sourceDocument.id).diagram;
    const fingerprint = createRenderFingerprint(model, {
      renderer: options.renderer, smetana: options.smetana, graphviz: options.graphviz, format, scale, page,
      pngPresentation: options.pngPresentation, ...(collection && { document: sourceDocument }),
    });
    if (target && await existingFresh(target, fingerprint)) {
      report('Skipped fresh output → ' + target);
      continue;
    }

    if (lastModel !== model) {
      lastModel = model;
      measured = await render(model, { renderer: options.renderer, smetana: options.smetana, graphviz: options.graphviz,
        pngPresentation: options.pngPresentation, metadata: true });
      measured.diagnostics.forEach(diagnostic);
    }
    let { svg } = page === undefined ? measured! : renderPageFromResult(measured!, page);
    if (collection) svg = withSvgMetadata(svg, { ...extractDiagramMetadata(svg)!, document: sourceDocument });
    const encoded = await encodeSvgExport(withRenderFingerprint(svg, fingerprint), format, scale);
    await write(encoded.data, target);
    if (target) report(`Rendered ${encoded.width} × ${encoded.height} → ${target}`);
  }
}
