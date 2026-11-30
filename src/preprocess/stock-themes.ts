import { createMemorySourceCatalog } from './catalog.js';
import { themePalettes } from './theme-palettes.js';

function hasLightText(ink: string): boolean {
  const source = ink.slice(1);
  const digits = source.length === 3 ? [...source].map(value => value.repeat(2)).join('') : source;
  const red = parseInt(digits.slice(0, 2), 16);
  const green = parseInt(digits.slice(2, 4), 16);
  const blue = parseInt(digits.slice(4, 6), 16);
  return red * 299 + green * 587 + blue * 114 >= 150_000;
}

/** PlantUML Themes, “List of available themes” and “Coloring message with
 * some procedures”. Lower observed palette facts through ordinary authoring
 * so source order and style cascade apply equally to presets and inline rules.
 * https://plantuml.com/theme */
function source(name: string): string {
  if (name === '_none_') return '';
  const palette = themePalettes[name]!;
  // Some native scenes leave the root page transparent. The bundled
  // defaults choose a backing color based on the observed main text.
  const background = palette.page ?? (hasLightText(palette.ink) ? '#23272e' : '#ffffff');
  const font = name === 'mono' ? 'monospaced' : '"Inkstick diagram"';
  const lines = [
    `skinparam BackgroundColor ${background}`,
    `skinparam defaultFontName ${font}`,
    '<style>',
    `root { FontColor ${palette.ink} }`,
    `element { LineColor ${palette.border}; FontColor ${palette.ink} }`,
    `arrow { LineColor ${palette.arrow}; FontColor ${palette.ink} }`,
    `activationbox { BackgroundColor ${palette.activation}; LineColor ${palette.border} }`,
    '</style>',
  ];
  for (const [helper, color] of Object.entries(palette.helpers ?? {}))
    lines.push(`!function $${helper}($text) !return "<b><color:${color}>"+$text+"</color></b>"`);
  return lines.join('\n');
}

export const builtinThemeNames = Object.freeze(['_none_', ...Object.keys(themePalettes)]);
export const builtinThemeCatalog = createMemorySourceCatalog({
  themes: Object.fromEntries(builtinThemeNames.map(name => [name, source(name)])),
});
