import { skinObservations, type SkinSurface } from './skin-observations.js';

export const stockSkinNames = Object.freeze(Object.keys(skinObservations));

const properties: Record<keyof SkinSurface, string> = {
  fill: 'BackgroundColor', pen: 'LineColor', width: 'LineThickness', corner: 'RoundCorner',
  dash: 'LineStyle', ink: 'FontColor', size: 'FontSize', face: 'FontStyle', shadow: 'Shadowing',
};

function selectorSource([selector, paint]: readonly [string, SkinSurface]): string {
  const path = selector.split(' ');
  const rule = Object.entries(paint).map(([key, value]) => properties[key as keyof SkinSurface] + ' ' + value);
  return path.join(' { ') + ' { ' + rule.join('; ') + ' }'.repeat(path.length);
}

/** The named palette becomes ordinary source CSS at its selection point.
 * Both readers consume the same style rules, including later author
 * overrides and color-scheme variants. See PlantUML Style Evolution,
 * “Current Working Model” and “Properties that can be styled”.
 * https://plantuml.com/style-evolution */
export function bundledSkin(name: string): { id: string; source: string } | undefined {
  if (!Object.hasOwn(skinObservations, name)) return;
  const observation = skinObservations[name]!;
  const lines = [
    'root { FontName "Inkstick diagram"; FontSize 14; FontStyle plain; FontColor #333333; HorizontalAlignment left; ' +
      `RoundCorner 0; DiagonalCorner 0; Shadowing ${observation.shadow} }`,
    ...observation.light.map(selectorSource),
  ];
  if (observation.dark?.length) lines.push('@media (prefers-color-scheme:dark) {', ...observation.dark.map(selectorSource), '}');
  return { id: `inkstick-skin:///${name}.skin`, source: lines.join('\n') };
}
