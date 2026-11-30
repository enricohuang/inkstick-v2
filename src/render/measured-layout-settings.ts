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
