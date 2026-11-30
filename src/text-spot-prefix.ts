/** PlantUML Class “Specific Spot” and Sequence “Stereotypes and Spots”.
 * A prefix is a spot only when it has one glyph and a color token.
 * Parenthesized labels outside that syntax remain ordinary captions.
 * https://plantuml.com/class-diagram#4b62dd14f1d33739
 * https://plantuml.com/sequence-diagram */
export function readSpotPrefix(authored: string) {
  const match = /^\s*\((\S)\s*,\s*([a-zA-Z0-9_]+|#[a-fA-F0-9]{6})\s*\)(.*)$/du.exec(authored);
  if (!match) return undefined;
  const [, label, color, suffix] = match;
  const [colorStart, colorEnd] = match.indices![2]!;
  return { label: label!, color: color!, suffix: suffix!, colorStart, colorEnd };
}
