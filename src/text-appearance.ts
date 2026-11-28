interface WeightStyle {
  bold?: boolean;
  weight?: number;
}

/** A later declaration of either weight form replaces an inherited
 * alternative. If one declaration supplies both, its shortcut wins.
 * This also lets an inline plain span clear a numeric default. */
export function withTextAppearance<T extends WeightStyle>(current: T | undefined, incoming: T): T {
  const result = { ...current, ...Object.fromEntries(Object.entries(incoming).filter(([, value]) => value !== undefined)) } as T;
  if (incoming.bold !== undefined && incoming.weight === undefined) delete result.weight;
  if (incoming.weight !== undefined && incoming.bold === undefined) delete result.bold;
  return result;
}

/** CSS Fonts Module Level 4 §2.2 describes numeric weight. With the
 * available bundled regular faces, extra weight is a synthetic stroke.
 * Include its width in layout so continuations reserve their exact ink.
 * https://www.w3.org/TR/css-fonts-4/#font-weight-prop */
export function fontStrokeWidth(style: WeightStyle, size: number): number {
  return Math.max(0, (requestedFontWeight(style) - 400) / 300) * size * .045;
}

export function requestedFontWeight(style: WeightStyle): number {
  return style.bold === undefined ? style.weight ?? 400 : style.bold ? 700 : 400;
}
