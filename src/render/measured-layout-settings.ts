import { portOutsets } from './measured-ports.js';
import type { ElkNode } from 'elkjs/lib/elk-api.js';

export function measuredLayoutSettings(node: ElkNode) {
  const options = node.layoutOptions ?? {};
  const padding = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const match of (options['elk.padding'] ?? '').matchAll(/(top|right|bottom|left)=(\d+(?:\.\d+)?)/g)) {
    padding[match[1] as keyof typeof padding] = Number(match[2]);
  }
  return { padding, direction: options['elk.direction'] ?? 'DOWN',
    nodeSpacing: Number(options['elk.spacing.nodeNode'] ?? 20),
    rankSpacing: Number(options['elk.layered.spacing.nodeNodeBetweenLayers'] ?? 40) };
}

const roundExtent = (value: number) => Math.max(1, Math.ceil(value));

/** An outside label contributes to the provider's footprint. Its body stays
 * at the measured offset, including when a provider returns a box center. */
export function measuredFootprints(nodes: readonly ElkNode[]) {
  return nodes.map(node => {
    const { left, right, top, bottom } = portOutsets(node);
    return { left, top, width: roundExtent((node.width ?? 0) + left + right),
      height: roundExtent((node.height ?? 0) + top + bottom) };
  });
}
