import type { Insets, TextStyle } from '../model.js';
import type { RichBlock } from '../rich-blocks.js';
import type { RichRun } from '../rich-text.js';

/** A layout row retains its visible text alongside block data. */
export interface RichTextRow {
  block: RichBlock;
  index: number;
  widthLimit: number;
  sourceLine: number;
  plainText: string;
  ruleWidth?: number;
}

interface RichInlineText {
  kind: 'rich-inline';
  runs: RichRun[];
  plainText: string;
  sourceLine: number;
}

export interface StyledTextRow {
  kind: 'styled-text';
  content: string | RichTextRow | RichInlineText;
  style: TextStyle;
  plainText: string;
  sourceLine: number;
  paddingInsets?: Insets;
}

export type TextContent = string | RichTextRow | RichInlineText | StyledTextRow;

/** Read the logical row string. Reinterpreting raw strings as markup
 * would change literal captions and lose the owner's formatting choice. */
export function textContentPlainText(content: TextContent): string {
  return typeof content === 'string' ? content : content.plainText;
}
