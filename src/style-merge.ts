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

/** Strip silhouette choices from drawing parts with no Node role.
 * An Actor head can retain its own choice on a Sequence lifeline. */
export function withoutNodeStyles({ actorStyle, packageStyle, packageFrame, ...style }: Style, retainActor = false): Omit<Style, 'packageStyle' | 'packageFrame'> {
  return retainActor && actorStyle !== undefined ? { ...style, actorStyle } : style;
}
