import { Resvg } from '@resvg/resvg-js';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { transferAuthoring } from '../authoring-context.js';
import { DiagramError } from '../diagnostics.js';
import type { Diagram } from '../model.js';
import { subdiagramDiagnosticAt, subdiagramLimits } from '../subdiagrams.js';
import { cjkFontPaths } from './cjk-fonts.js';
import { withRegisteredFontFiles } from './font-resources.js';
import { resolvePageStyle } from './page-style.js';
import { readStaticSvg } from './svg-scene.js';
import { materializeSvgDimensions, svgPhysicalViewport } from './svg-viewport.js';
import { fontPath, excalifontPath, monoFontPath } from './text.js';

export interface SubdiagramNotice { attribute: string; text: string }
export interface PreparedSubdiagram {
  width: number;
  height: number;
  uri: string;
  digest: string;
  notices: readonly SubdiagramNotice[];
}
export type PreparedSubdiagrams = Readonly<Record<string, PreparedSubdiagram>>;

// Object spreads used for view projections retain the prepared vector map.
// Canonical JSON, public schemas and diagram metadata contain only models.
const preparedResources = Symbol('inkstick.preparedSubdiagrams');
type PreparedDiagram = Diagram & { [preparedResources]?: PreparedSubdiagrams };
export const diagramSubdiagramResources = (diagram: PreparedDiagram) => diagram[preparedResources];

const bundledFonts = [fontPath, excalifontPath, monoFontPath].map(path => fileURLToPath(path));

function childAppearance(host: Diagram, child: Diagram): Diagram {
  const colorScheme = child.colorScheme ?? host.colorScheme;
  const handwritten = child.exportOptions?.handwritten ?? host.exportOptions?.handwritten;
  const view = { ...child, colorScheme };
  // PlantUML “Sub-diagram”, Basic example. An independent page defaults
  // to white and can set its own paint, including a transparent fill.
  // https://plantuml.com/sub-diagram
  const page = resolvePageStyle(view);
  return {
    ...view,
    pageStyle: { ...page, background: page.background ?? (colorScheme === 'dark' ? '#1b1b1b' : 'white') },
    exportOptions: { ...child.exportOptions, ...(handwritten !== undefined && { handwritten }),
      svg: { ...child.exportOptions?.svg, interactive: false, responsiveColorScheme: false } },
  };
}

function snapshotNotices(svg: string): SubdiagramNotice[] {
  const notices: SubdiagramNotice[] = [];
  for (const node of Array.from(readStaticSvg(svg).getElementsByTagName('metadata'))) {
    for (const { name, value } of Array.from(node.attributes)) {
      if (/^data-inkstick-[a-z-]+-licenses?$/.test(name) && value === 'true' && node.textContent)
        notices.push({ attribute: name, text: node.textContent });
    }
  }
  return notices;
}

/** SVG 2 §§2.2.6, 12.3. An isolated image keeps IDs and styles local.
 * Outline with the same captured faces so secure static readers can paint
 * the child without loading fonts or inheriting typography from the host.
 * https://www.w3.org/TR/SVG2/embedded.html#ImageElement */
export async function prepareSubdiagramResources(
  diagram: Diagram, draw: (child: Diagram) => Promise<{ svg: string }>,
): Promise<Diagram> {
  if (!Object.keys(diagram.subdiagrams ?? {}).length) return diagram;
  const resources: Record<string, PreparedSubdiagram> = Object.create(null);
  let bytes = 0;
  for (const [id, entry] of Object.entries(diagram.subdiagrams!)) {
    try {
      const { svg } = await draw(childAppearance(diagram, entry.diagram));
      const viewport = svgPhysicalViewport(svg);
      const scale = entry.scale ?? 1;
      const width = viewport.width * scale, height = viewport.height * scale;
      if (!(width > 0 && height > 0 && Math.max(width, height) <= subdiagramLimits.dimension))
        throw new RangeError('Subdiagram footprint exceeds 8192 logical pixels per side. Reduce its model or scale.');
      const outlined = withRegisteredFontFiles(svg, files => new Resvg(materializeSvgDimensions(svg), {
        font: { fontFiles: [...bundledFonts, ...cjkFontPaths(svg), ...files], loadSystemFonts: false, defaultFontFamily: 'Kalam' },
      }).toString())
        // RFC 2397 §2. The native serializer inserts a space before
        // the Base64 data. Emit the data URL in its portable compact form.
        .replace(/(data:image\/(?:svg\+xml|png|jpeg|gif);base64,)\s+/g, '$1');
      bytes += Buffer.byteLength(outlined);
      if (bytes > subdiagramLimits.vectorBytes)
        throw new RangeError('Prepared subdiagrams exceed 16 million vector bytes. Reduce child count or artwork complexity.');
      const uri = 'data:image/svg+xml;base64,' + Buffer.from(outlined).toString('base64');
      // A definition owns its measured viewport. Two scales of the same
      // vector must remain distinct when they are painted side by side.
      const digest = createHash('sha256').update(outlined).update(`\n${width}x${height}`).digest('hex');
      resources[id] = Object.freeze({ width, height, uri, digest, notices: Object.freeze(snapshotNotices(svg)) });
    } catch (error) {
      if (error instanceof DiagramError)
        throw new DiagramError(error.diagnostics.map(item => subdiagramDiagnosticAt(id, item)));
      throw new DiagramError([{ severity: 'error', code: 'subdiagram-render', path: `subdiagrams.${id}`,
        message: error instanceof Error ? error.message : String(error),
        hint: 'Reduce child dimensions/complexity or use a smaller positive scale.' }]);
    }
  }
  const prepared = { ...diagram, [preparedResources]: Object.freeze(resources) };
  transferAuthoring(diagram, prepared);
  return prepared;
}
