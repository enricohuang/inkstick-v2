import { createHash } from 'node:crypto';
import { diagramDisplayCaptions, locateDisplayColumn, type ImageUse } from './display-text.js';
import type { SourceMap } from './text-source.js';

export interface CapturedImageUse extends ImageUse { key: string }

/** A physical member identity distinguishes identical relative names
 * from two libraries. The canonical key depends only on that identity. */
export function archiveImageKey(member: string): string {
  return 'archive-image:' + createHash('sha256').update(member).digest('hex');
}

function rewriteCaption(text: string, uses: readonly CapturedImageUse[]) {
  const source = text.replace(/\r\n?/g, '\n');
  const origin: number[] = [];
  const excerpts: string[] = [];
  let cursor = 0;
  const append = (end: number) => {
    excerpts.push(source.slice(cursor, end));
    while (cursor < end) origin.push(cursor++);
  };
  for (const { offset, length, key, reference } of uses) {
    append(offset);
    const scale = reference.scale === 1 ? '' : `{scale=${reference.scale}}`;
    const tag = `<img:${key}${scale}>`;
    excerpts.push(tag);
    for (let column = 0; column < tag.length; column++) origin.push(offset);
    cursor = offset + length;
  }
  append(source.length);
  return { source, text: excerpts.join(''), origin };
}

/** Rewrite parsed tags inside a clone of the canonical model. Every
 * inserted unit maps back to the authored tag opening. Following text
 * retains its columns even if the resource key grew substantially. */
export function rewriteCapturedImageUses<T extends object>(input: T, uses: readonly CapturedImageUse[], map: SourceMap): T {
  if (!uses.length) return input;
  const byCaption = new Map<string, CapturedImageUse[]>();
  for (const use of uses) {
    const group = byCaption.get(use.path);
    if (group) group.push(use);
    else byCaption.set(use.path, [use]);
  }
  const updated = structuredClone(input);
  for (const caption of diagramDisplayCaptions(input)) {
    const replacements = byCaption.get(caption.path);
    if (!replacements) continue;
    const rewritten = rewriteCaption(caption.text, replacements.sort((left, right) => left.offset - right.offset));
    const timingState = caption.keys[0] === 'tracks' && caption.keys[2] === 'states' && caption.keys.length === 4;
    const parent = caption.keys.slice(0, timingState ? -2 : -1).reduce(
      (owner, key) => owner[key] as Record<string, unknown>, updated as Record<string, unknown>);
    let path = caption.path;
    if (timingState) {
      // Timing uses the original state as an event key. Change its
      // display alias while keeping all state transitions addressable.
      parent.stateLabels = { ...(parent.stateLabels as Record<string, string> | undefined), [caption.text]: rewritten.text };
      path = `tracks.${caption.keys[1]}.stateLabels.${caption.text}`;
    } else parent[caption.keys.at(-1)!] = rewritten.text;

    let before = 0, after = 0;
    const originalLines = rewritten.source.split('\n');
    for (const [row, text] of rewritten.text.split('\n').entries()) {
      const display = map[`${caption.path}.$display.${row}`];
      if (display) {
        const displayOrigins = Array.from({ length: text.length }, (_, offset) => ({
          offset, length: 1, location: locateDisplayColumn(display, rewritten.origin[after + offset]! - before + 1),
        }));
        map[`${path}.$display.${row}`] = { ...display, displayOrigins,
          displayColumns: displayOrigins.map(span => span.location.column) };
      }
      before += originalLines[row]!.length + 1;
      after += text.length + 1;
    }
  }
  return updated;
}
