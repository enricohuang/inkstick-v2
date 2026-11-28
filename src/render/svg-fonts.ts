import { readFileSync } from 'node:fs';
import { create as createFont, type Font } from 'fontkit';
import { excalidrawTextMetrics, inkstickTextMetrics, monoTextMetrics } from './text.js';
import { cjkFont, cjkFontNotice } from './cjk-fonts.js';

let fonts: ReadonlyMap<string, Font> | undefined;

/** These faces use exactly the bytes captured by the layout backends. */
export function svgBundledFont(family: string): Font | undefined {
  fonts ??= new Map([inkstickTextMetrics(), excalidrawTextMetrics(), monoTextMetrics()].map(metric =>
    [metric.family, createFont(Buffer.from(metric.embeddedFont, 'base64')) as Font]));
  return fonts.get(family) ?? cjkFont(family)?.font;
}

export function svgFontFamily(value = 'Kalam'): string {
  return value.split(',')[0]!.replace(/["']/g, '').trim();
}

let notices: string | undefined;

/** Outlined glyphs are redistributable assets and keep their copyright notices. */
export function svgBundledFontNotices(includeCjk = false): string {
  notices ??= [
    ['Kalam', 'OFL.txt'], ['Inkstick Excalifont', 'Excalifont-OFL.txt'], ['Inkstick Mono', 'Mono-OFL.txt'],
  ].map(([family, filename]) => family + '\n' + readFileSync(new URL('../../assets/fonts/' + filename, import.meta.url), 'utf8')).join('\n\n');
  return includeCjk ? notices + '\n\n' + cjkFontNotice() : notices;
}
