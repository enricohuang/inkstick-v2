import type { GraphvizProcessOptions } from './graphviz-process.js';
import type { SmetanaOptions } from './smetana-runtime.js';
import type { Diagram, TextFormat, TextWidths } from '../model.js';
import type { PreprocessOptions } from '../preprocess/types.js';
import type { Options } from 'roughjs/bin/core.js';
import { excalidrawTextMetrics, inkstickTextMetrics, monoTextMetrics, type TextMetrics } from './text.js';
import { generateRoughOptions } from './vendor/excalidraw.js';
import { formattedTextMetrics } from './rich-layout.js';
import { textWidthMatcher } from '../text-widths.js';
import { fontReferences, type FontAliases, type Fonts } from '../fonts.js';
import { registeredFontResolver } from './registered-fonts.js';
import { baseAppearance } from './base-appearance.js';
import type { Sprites } from '../sprites.js';
import type { Images } from '../images.js';
import { diagramSubdiagramResources, type PreparedSubdiagrams } from './subdiagrams.js';
import { brailleTextMetrics } from './braille-caption.js';
import type { PngPresentation } from './png-presentation.js';

export const rendererNames = ['inkstick', 'excalidraw'] as const;
export type RendererName = typeof rendererNames[number];

export interface RenderOptions {
  smetana?: SmetanaOptions;
  graphviz?: GraphvizProcessOptions;
  renderer?: RendererName;
  metadata?: boolean;
  preprocess?: PreprocessOptions;
  /** Fixed dot artwork for PNG encoding. */
  pngPresentation?: PngPresentation;
}

export interface PrimitiveGeometry {
  type: 'rectangle' | 'ellipse' | 'polygon' | 'line' | 'path';
  width: number;
  height: number;
  rounded?: boolean;
}

export interface RenderingBackend {
  readonly id: RendererName;
  readonly text: TextMetrics;
  readonly ink: string;
  readonly strokeWidth: number;
  readonly appearance?: ReturnType<typeof baseAppearance>;
  readonly defaultRoughness?: number;
  roughOptions(input: Options, geometry: PrimitiveGeometry): Options;
}

export function getDiagramRenderingBackend(diagram: Diagram, options: RenderOptions): RenderingBackend {
  if (options.pngPresentation === 'braille') return {
    ...getRenderingBackend('inkstick'), text: brailleTextMetrics(diagram.textFormat), ink: '#000000',
  };
  const backend = getRenderingBackend(options.renderer, diagram.textFormat, diagram.exportOptions?.svg?.textWidths,
    true, diagram.fonts, diagram.fontAliases, diagram.sprites, diagram.images, diagramSubdiagramResources(diagram));
  const appearance = diagram.theme === 'paper' && diagram.colorScheme !== 'dark' ? undefined
    : baseAppearance(diagram.theme, diagram.colorScheme);
  const themed = appearance ? { ...backend, appearance, ink: appearance.contrastingInk ?? backend.ink } : backend;
  // PlantUML “Handwritten diagram style”. Keep the default pen separate
  // from theme selection, font metrics, and each figure's explicit pen.
  // https://plantuml.com/handwritten
  const handwritten = diagram.exportOptions?.handwritten;
  return handwritten === undefined ? themed
    : { ...themed, defaultRoughness: handwritten ? Math.max(1, appearance?.roughness ?? 1) : 0 };
}

export function getRenderingBackend(name: RendererName = 'inkstick', format: TextFormat = 'plain',
  widthsOrSprites?: Readonly<TextWidths> | Readonly<Sprites>, fallbackOrImages: boolean | Readonly<Images> = false,
  fonts?: Readonly<Fonts>, aliases?: Readonly<FontAliases>, diagramSprites?: Readonly<Sprites>,
  diagramImages?: Readonly<Images>, subdiagrams?: PreparedSubdiagrams): RenderingBackend {
  const first = Object.values(widthsOrSprites ?? {})[0];
  const suppliedSprites = typeof first === 'object' && first !== null && 'kind' in first;
  const sprites = diagramSprites ?? (suppliedSprites ? widthsOrSprites as Readonly<Sprites> : undefined);
  const widths = suppliedSprites ? undefined : widthsOrSprites as Readonly<TextWidths> | undefined;
  const cjkFallback = typeof fallbackOrImages === 'boolean' && fallbackOrImages;
  const images = diagramImages ?? (typeof fallbackOrImages !== 'boolean' ? fallbackOrImages : undefined);
  const match = widths && Object.keys(widths).length ? textWidthMatcher(widths) : undefined;
  const references = fontReferences(fonts, aliases);
  const captured = fonts && Object.keys(fonts).length ? registeredFontResolver(fonts) : undefined;
  const formatText = (text: TextMetrics) => {
    const configured: TextMetrics = match || cjkFallback || sprites || images || subdiagrams
      ? { ...text, widthSamples: match, cjkFallback, sprites, images, ...(subdiagrams && { subdiagrams }) } : text;
    if (!references.size) return formattedTextMetrics(configured, format);
    return formattedTextMetrics({ ...configured,
      knownFont: family => references.has(family.toLowerCase()),
      resolveFont(style) {
        const target = style.font && references.get(style.font.toLowerCase());
        if (target === 'diagram') return text;
        if (target === 'mono') return monoTextMetrics();
        if (target) return captured?.({ ...style, font: target });
      },
    }, format);
  };
  if (name === 'excalidraw') {
    return {
      id: name,
      text: formatText(excalidrawTextMetrics()),
      ink: '#1e1e1e',
      strokeWidth: 2,
      roughOptions: (input, geometry) => generateRoughOptions(geometry, input),
    };
  }
  if (name === 'inkstick') {
    return { id: name, text: formatText(inkstickTextMetrics()), ink: '#263449', strokeWidth: 1.6, roughOptions: input => input };
  }
  throw new RangeError(`Unknown renderer "${name}". Use ${rendererNames.join(' or ')}.`);
}
