import { createRequire } from 'node:module';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { SvgSpriteSchema, type SvgSprite } from './svg-sprites.js';

export type MathSyntax = 'asciimath' | 'latex';
export interface MathReference { syntax: MathSyntax; source: string }
export interface MathVector extends SvgSprite { baseline: number; mathml: string }

export const maxMathCharacters = 4096;
export const maxMathDepth = 64;
const maxMathSvgCharacters = 200_000;
export const mathPackages = Object.freeze([
  'base', 'ams', 'newcommand', 'textmacros', 'color', 'boldsymbol', 'mathtools', 'cancel', 'bbox', 'enclose',
] as const);

export class MathError extends Error {
  constructor(message: string, readonly unsupported = false,
    readonly hint = 'Check the formula and close matching braces; use <math>AsciiMath</math> or <latex>TeX</latex>.') {
    super(message);
  }
}

/** PlantUML, “Ascii Math syntax for complex formulas”, defines two
 * paired display envelopes. Formula punctuation belongs to the
 * expression, including a comparison that looks like an angle tag.
 * https://plantuml.com/ascii-math */
export function mathSpan(text: string, start: number): { reference: MathReference; end: number } | undefined {
  const tag = text.startsWith('<math>', start) ? 'math' : text.startsWith('<latex>', start) ? 'latex' : undefined;
  if (!tag) return;
  const openingEnd = start + tag.length + 2;
  const close = '</' + tag + '>';
  const closingStart = text.indexOf(close, openingEnd);
  if (closingStart === -1) throw new MathError(`Unclosed <${tag}> formula.`, false,
    `Add ${close} on the same display line. Use <code> to show literal markup.`);
  return { reference: { syntax: tag === 'math' ? 'asciimath' : 'latex', source: text.slice(openingEnd, closingStart) },
    end: closingStart + close.length };
}

const emptyFormula: Readonly<MathVector> = Object.freeze({
  kind: 'svg', width: 0, height: 0, baseline: 0,
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>',
  mathml: '<math xmlns="http://www.w3.org/1998/Math/MathML"/>',
});
const cache = new Map<string, Readonly<MathVector>>();
let compileFormula: ((reference: MathReference) => MathVector) | undefined;

function readFormulaVector(raw: string, mathml: string): MathVector {
  if (raw.length > maxMathSvgCharacters)
    throw new MathError('Mathematical vector output exceeds 200000 characters.', true, 'Split the expression into smaller formulas.');
  const svg = new DOMParser({ onError: (_level, message) => { throw new MathError(message); } })
    .parseFromString(raw, 'image/svg+xml').documentElement!;
  const nodes = [svg, ...Array.from(svg.getElementsByTagName('*'))];
  if (nodes.some(node => node.localName === 'merror' || node.getAttribute('data-mml-node') === 'merror'))
    throw new MathError('The mathematics engine rejected this expression.');
  if (nodes.some(node => node.localName === 'text'))
    throw new MathError('This formula contains a character outside the bundled mathematical font.', true,
      'Use supported TeX symbols or put prose outside the formula; system-font fallback is not used.');
  if (nodes.length > 10_000)
    throw new MathError('A formula exceeds 10000 vector elements.', true, 'Split the expression into smaller formulas.');
  for (const node of nodes) {
    for (const attribute of Array.from(node.attributes)) {
      if (attribute.name.startsWith('data-') || attribute.name === 'role' || attribute.name === 'focusable')
        node.removeAttribute(attribute.name);
    }
  }
  svg.removeAttribute('style');
  // SVG 2 §8.6 defines the viewBox origin and extent. MathJax's outline
  // coordinates use thousandths of an em. Its y origin gives the rise
  // above the text baseline independently of the formula's total height.
  // https://www.w3.org/TR/SVG2/coords.html#ViewBoxAttribute
  const box = (svg.getAttribute('viewBox') ?? '').split(/\s+/).map(Number);
  const width = box[2]! / 1000, height = box[3]! / 1000;
  if (box.length !== 4 || box.some(value => !Number.isFinite(value)) || width < 0 || height < 0 || Math.max(width, height) > 1024)
    throw new MathError('Formula dimensions exceed the vector resource budget.', true, 'Reduce the expression dimensions.');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  const vector: MathVector = {
    kind: 'svg', width, height, baseline: -box[1]! / 1000, svg: new XMLSerializer().serializeToString(svg), mathml,
  };
  if (width && height && !SvgSpriteSchema.safeParse({ kind: 'svg', width, height, svg: vector.svg }).success)
    throw new MathError('The formula needs additional SVG resource support.', true,
      'Use static mathematical expressions without external paints, links or media.');
  return vector;
}

function createFormulaCompiler(): (reference: MathReference) => MathVector {
  // MathJax 4.1 direct modules keep startup and fonts local. Add only
  // the fixed TeX packages that this display dialect exposes.
  const require = createRequire(import.meta.url);
  const { mathjax } = require('@mathjax/src/js/mathjax.js') as typeof import('@mathjax/src/js/mathjax.js');
  const { TeX } = require('@mathjax/src/js/input/tex.js') as typeof import('@mathjax/src/js/input/tex.js');
  const { AsciiMath } = require('@mathjax/src/js/input/asciimath.js') as typeof import('@mathjax/src/js/input/asciimath.js');
  const { SVG } = require('@mathjax/src/js/output/svg.js') as typeof import('@mathjax/src/js/output/svg.js');
  const { MathJaxTexFont } = require('@mathjax/mathjax-tex-font/js/svg.js') as typeof import('@mathjax/mathjax-tex-font/js/svg.js');
  const { liteAdaptor } = require('@mathjax/src/js/adaptors/liteAdaptor.js') as typeof import('@mathjax/src/js/adaptors/liteAdaptor.js');
  const { RegisterHTMLHandler } = require('@mathjax/src/js/handlers/html.js') as typeof import('@mathjax/src/js/handlers/html.js');
  const { SerializedMmlVisitor } = require('@mathjax/src/js/core/MmlTree/SerializedMmlVisitor.js') as typeof import('@mathjax/src/js/core/MmlTree/SerializedMmlVisitor.js');
  const { STATE } = require('@mathjax/src/js/core/MathItem.js') as typeof import('@mathjax/src/js/core/MathItem.js');
  for (const path of [
    'base/Base', 'ams/Ams', 'newcommand/Newcommand', 'textmacros/TextMacros', 'color/Color',
    'boldsymbol/Boldsymbol', 'mathtools/Mathtools', 'cancel/Cancel', 'bbox/Bbox', 'enclose/Enclose',
  ]) require('@mathjax/src/js/input/tex/' + path + 'Configuration.js');
  const adaptor = liteAdaptor();
  RegisterHTMLHandler(adaptor);

  type LiteNode = Parameters<typeof adaptor.outerHTML>[0];
  const removeSourceAnnotations = (node: LiteNode, depth = 0): void => {
    if (depth > 100)
      throw new MathError('Mathematical SVG nesting exceeds 100 levels.', true, 'Reduce nested mathematical groups.');
    // The lite adaptor writes HTML attributes. Erase source annotations
    // before XML parsing and keep the semantic error marker until checked.
    for (const { name } of adaptor.allAttributes(node)) {
      if (name.startsWith('data-') && name !== 'data-mml-node') adaptor.removeAttribute(node, name);
    }
    for (const child of adaptor.childNodes(node)) {
      if (!adaptor.kind(child).startsWith('#')) removeSourceAnnotations(child as LiteNode, depth + 1);
    }
  };

  return ({ syntax, source }) => {
    // A fresh input parser isolates local macros and equation counters.
    const input = syntax === 'latex' ? new TeX({
      packages: [...mathPackages], maxBuffer: maxMathCharacters, maxMacros: 1000,
      formatError: (_jax: unknown, error: Error) => { throw error; },
    }) : new AsciiMath({});
    let mathml = '';
    const document = mathjax.document('', {
      InputJax: input,
      // MathJax 4.1 SVG Output Processor Options, fontCache. Embed
      // glyph paths directly so each vector keeps its own geometry.
      // https://docs.mathjax.org/en/v4.1/options/output/svg.html#option-fontCache
      OutputJax: new SVG({ fontData: MathJaxTexFont, fontCache: 'none', mtextInheritFont: false, merrorInheritFont: false }),
      compileError: (_doc: unknown, _formula: unknown, error: Error) => { throw error; },
      renderActions: {
        capture: [STATE.CONVERT! + 1, () => {}, (formula: { root: import('@mathjax/src/js/core/MmlTree/MmlNode.js').MmlNode }) => {
          mathml = new SerializedMmlVisitor().visitTree(formula.root);
        }],
      },
    });
    const output = document.convert(source, { display: true, em: 16, ex: 8, containerWidth: 1_000_000 });
    const node = adaptor.firstChild(output) as LiteNode;
    removeSourceAnnotations(node);
    return readFormulaVector(adaptor.outerHTML(node), mathml);
  };
}

const extraTexCommand = /\\(require|input|include|includegraphics|href|url|htmlClass|htmlId|htmlStyle|htmlData|style|class|cssId|setOptions|def|gdef|edef|xdef|write|read|special|rotatebox|reflectbox|scalebox|resizebox)\b/;

function validateFormula({ syntax, source }: MathReference): void {
  if (syntax !== 'latex' && syntax !== 'asciimath' || typeof source !== 'string')
    throw new MathError('Use a latex or asciimath expression.');
  if (source.length > maxMathCharacters)
    throw new MathError('A formula is limited to 4096 characters.', true, 'Split the expression into smaller formulas.');
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(source)) throw new MathError('A formula contains an invalid control character.');
  const unsupported = syntax === 'latex' && extraTexCommand.exec(source);
  if (unsupported) throw new MathError(`TeX command \\${unsupported[1]} needs additional support.`, true,
    'Use mathematical commands, put links around the formula, and place images alongside it. Dynamic packages/resources and global definitions are not enabled.');
  const open = syntax === 'latex' ? '{' : '([{', close = syntax === 'latex' ? '}' : ')]}';
  let depth = 0;
  for (let index = 0; index < source.length; index++) {
    const char = source[index]!;
    if (char === '\\') { index++; continue; }
    if (open.includes(char) && ++depth > maxMathDepth)
      throw new MathError('Formula nesting exceeds 64 levels.', true, 'Reduce nested mathematical groups.');
    if (close.includes(char)) depth = Math.max(0, depth - 1);
  }
}

export function compileMath(reference: MathReference): Readonly<MathVector> {
  validateFormula(reference);
  if (!reference.source.trim()) return emptyFormula;
  const key = JSON.stringify([reference.syntax, reference.source]);
  const existing = cache.get(key);
  if (existing) {
    cache.delete(key);
    cache.set(key, existing);
    return existing;
  }
  let vector: MathVector;
  try {
    vector = (compileFormula ??= createFormulaCompiler())(reference);
  } catch (error) {
    if (error instanceof MathError) throw error;
    const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : String(error);
    throw new MathError('Invalid mathematical expression: ' + message, /maximum|buffer|infinite|too many/i.test(message));
  }
  const result = Object.freeze(vector);
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(key, result);
  return result;
}

export function mathFootprint(reference: MathReference, size: number): { width: number; height: number; baseline: number } {
  const vector = compileMath(reference);
  const width = vector.width * size, height = vector.height * size, baseline = vector.baseline * size;
  if (!Number.isFinite(size) || size < 0 || !Number.isFinite(width) || !Number.isFinite(height) || Math.max(width, height) > 8192)
    throw new MathError('Mathematical footprint exceeds 8192 logical pixels.', true, 'Reduce the formula font size or expression dimensions.');
  return { width, height, baseline };
}
