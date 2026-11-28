import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { render, rendererNames, svgToPng } from '@inkstick/core';

const examples = new Map([
  ['activity', 'activity.json'],
  ['activity-conditional', 'activity-conditional.ink'],
  ['activity-fork-join', 'activity-fork-join.json'],
  ['activity-swimlanes', 'activity-swimlanes.json'],
  ['activity-text', 'activity.ink'],
  ['class', 'class.ink'],
  ['page-background', 'page-background.json'],
  ['page-background-text', 'page-background.ink'],
  ['page-background-style', 'page-background-style.ink'],
  ['page-margins', 'page-margins.json'],
  ['page-margins-style', 'page-margins.ink'],
  ['page-border', 'page-border.json'],
  ['page-border-source', 'page-border.ink'],
  ['document-captions', 'document-captions.json'],
  ['document-captions-source', 'document-captions.ink'],
  ['document-annotations', 'document-annotations.ink'],
  ['document-cover', 'document-cover.ink'],
  ['document-mainframe', 'document-mainframe.json'],
  ['document-mainframe-source', 'document-mainframe.ink'],
  ['document-frame-paints', 'document-frame-paints.json'],
  ['document-frame-patterns', 'document-frame-patterns.json'],
  ['document-typography', 'document-typography.json'],
  ['document-weights', 'document-weights.json'],
  ['document-contrast', 'document-contrast.json'],
  ['document-spacing', 'document-spacing.json'],
  ['document-wrapping', 'document-wrapping.json'],
  ['document-outline-wrapping', 'document-outline-wrapping.json'],
  ['document-code-wrapping', 'document-code-wrapping.json'],
  ['document-table-wrapping', 'document-table-wrapping.json'],
  ['document-table-contrast', 'document-table-contrast.json'],
  ['document-style-rules', 'document-style-rules.json'],
  ['document-frames-source', 'document-frames-source.ink'],
  ['document-foreground-source', 'document-foreground-source.ink'],
  ['document-weights-source', 'document-weights-source.ink'],
  ['document-sizes-source', 'document-sizes-source.ink'],
  ['document-spacing-source', 'document-spacing-source.ink'],
  ['document-wrap-source', 'document-wrap-source.ink'],
  ['document-root-paint', 'document-root-paint.ink'],
  ['document-root-type', 'document-root-type.ink'],
  ['document-legacy-frame', 'document-legacy-frame.ink'],
  ['document-legacy-block', 'document-legacy-block.ink'],
  ['document-legacy-sheet', 'document-legacy-sheet.ink'],
  ['document-legacy-type', 'document-legacy-type.ink'],
  ['document-notices', 'document-notices.json'],
  ['export-sizing', 'export-sizing.ink'],
  ['class-template', 'class-template.json'],
  ['class-catalog', 'class-catalog.ink'],
  ['relationship-ends', 'relationship-ends.ink'],
  ['relationship-paired-ends', 'relationship-paired-ends.ink'],
  ['relationship-colon-labels', 'relationship-colon-labels.ink'],
  ['relationship-reading', 'relationship-reading.ink'],
  ['association-class', 'association-class.json'],
  ['association-qualifiers', 'association-qualifiers.json'],
  ['communication', 'communication.json'],
  ['component', 'component.ink'],
  ['component-assembly', 'component-assembly.json'],
  ['component-interfaces', 'component-interfaces.json'],
  ['component-provided', 'component-provided.ink'],
  ['composite-ports', 'composite-ports.json'],
  ['composite-structure', 'composite-structure.json'],
  ['deployment', 'deployment.json'],
  ['deployment-bindings', 'deployment-bindings.json'],
  ['deployment-legacy', 'deployment-legacy.ink'],
  ['deployment-text', 'deployment.ink'],
  ['flowchart', 'flowchart.json'],
  ['flowchart-text', 'flowchart.ink'],
  ['interaction-overview', 'interaction-overview.json'],
  ['object', 'object.ink'],
  ['package', 'package.ink'],
  ['profile', 'profile.json'],
  ['sequence', 'sequence.ink'],
  ['sequence-actor', 'sequence-actor.ink'],
  ['sequence-branches', 'sequence-branches.ink'],
  ['sequence-references', 'sequence-references.ink'],
  ['sequence-boundaries', 'sequence-boundaries.ink'],
  ['sequence-message-ends', 'sequence-message-ends.json'],
  ['sequence-operands', 'sequence-operands.json'],
  ['sequence-receive-rows', 'sequence-receive-rows.json'],
  ['state', 'state.json'],
  ['state-pseudostates', 'state-pseudostates.json'],
  ['state-regions', 'state-regions.json'],
  ['state-text', 'state.ink'],
  ['timing', 'timing.json'],
  ['timing-categorical', 'timing-categorical.ink'],
  ['timing-anchors', 'timing-anchors.ink'],
  ['timing-handoff', 'timing-handoff.ink'],
  ['timing-inspection', 'timing-inspection.ink'],
  ['timing-windows', 'timing-windows.ink'],
  ['timing-scale', 'timing-scale.ink'],
  ['timing-ribbons', 'timing-ribbons.ink'],
  ['timing-binary', 'timing-binary.ink'],
  ['timing-uncertainty', 'timing-uncertainty.ink'],
  ['timing-paints', 'timing-paints.ink'],
  ['timing-analog', 'timing-analog.ink'],
  ['timing-periodic', 'timing-periodic.json'],
  ['timing-clock', 'timing-clock.ink'],
  ['timing-elapsed', 'timing-elapsed.ink'],
  ['timing-calendar', 'timing-calendar.ink'],
  ['timing-display-zone', 'timing-display-zone.json'],
  ['runtime-calendar', 'runtime-calendar.ink'],
  ['runtime-sampling', 'runtime-sampling.ink'],
  ['runtime-context', 'runtime-context.ink'],
  ['preprocess-string-labels', 'preprocess-string-labels.ink'],
  ['preprocess-json-inspection', 'preprocess-json-inspection.ink'],
  ['preprocess-device-code', 'preprocess-device-code.ink'],
  ['preprocess-escaped-lines', 'preprocess-escaped-lines.ink'],
  ['sequence-display-rows', 'sequence-display-rows.ink'],
  ['sequence-tabular-caption', 'sequence-tabular-caption.ink'],
  ['document-caption-alignment', 'document-caption-alignment.ink'],
  ['sequence-caption-alignment', 'sequence-caption-alignment.ink'],
  ['sequence-guard-alignment', 'sequence-guard-alignment.ink'],
  ['document-caption-bodies', 'document-caption-bodies.ink'],
  ['timing-gaps', 'timing-gaps.json'],
  ['timing-exact-captions', 'timing-exact-captions.json'],
  ['use-case', 'use-case.json'],
  ['use-case-text', 'use-case.ink'],
]);
const args = process.argv.slice(2);
if (args.includes('--list')) {
  console.log([...examples.keys()].join('\n'));
  process.exit(0);
}
const selected = args.length ? [...new Set(args)] : [...examples.keys()];
for (const name of selected) {
  if (!examples.has(name)) throw new Error(`Unknown example "${name}". Use npm run examples -- --list.`);
}
const output = new URL('../output/gallery/', import.meta.url);
await mkdir(output, { recursive: true });
for (const name of selected) {
  const filename = examples.get(name);
  const source = await readFile(new URL(`../examples/${filename}`, import.meta.url), 'utf8');
  const diagram = filename.endsWith('.json') ? JSON.parse(source) : source;
  for (const renderer of rendererNames) {
    const { svg } = await render(diagram, { renderer });
    const file = `${name}-${renderer}`;
    await writeFile(new URL(`${file}.svg`, output), svg);
    await writeFile(new URL(`${file}.png`, output), svgToPng(svg));
    console.log(`output/gallery/${file}.{svg,png}`);
  }
}
