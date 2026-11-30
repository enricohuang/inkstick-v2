import type { Style } from './model.js';
import { withTextAppearance } from './text-appearance.js';

export function mergeStyles(styles: readonly (Style | undefined)[]): Style | undefined {
  const result: Style = {};
  for (const style of styles) {
    if (!style) continue;
    const { text, ...fields } = style;
    if (fields.line !== undefined && fields.dash === undefined) delete result.dash;
    if (fields.dash !== undefined && fields.line === undefined) delete result.line;
    Object.assign(result, Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)));
    if (text) result.text = withTextAppearance(result.text, text);
  }
  return Object.keys(result).length ? result : undefined;
}

/** A general style can carry an Actor silhouette choice. Draw-only
 * parts with no Actor role should consume the rest of the style. */
export function withoutActorStyle({ actorStyle, ...style }: Style): Omit<Style, 'actorStyle'> {
  return style;
}
