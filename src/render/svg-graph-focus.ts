import type { DiagramNode, GraphType } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import { escapeXml } from './text.js';

/** Emit the identities of the painted elements after layout. Connected
 * ports and attachment marks use the owning node's graph identity. */
export function drawFocusNode(canvas: DrawingSurface, node: DiagramNode, enabled: boolean, paint: () => void): void {
  if (!enabled) return paint();
  const parent = node.parent ? ` data-svg-focus-parent="${escapeXml(node.parent)}"` : '';
  canvas.group(`data-svg-focus-node="${escapeXml(node.id)}"${parent}`, paint);
}

export function drawFocusContext(canvas: DrawingSurface, owners: readonly string[], enabled: boolean,
  paint: () => void, connects = false): void {
  if (!enabled) return paint();
  const attribute = connects ? 'data-svg-focus-owners' : 'data-svg-focus-context';
  canvas.group(`${attribute}="${escapeXml(JSON.stringify([...new Set(owners)]))}"`, paint);
}

/** PlantUML SVG, “Interactive SVG” motivates one-hop focus. Serialize
 * relationships and geometry before supplying the painted graph records
 * to the browser. The selection state lives with the SVG root.
 * https://plantuml.com/svg
 * WAI-ARIA APG, Button Pattern, specifies the keyboard and toggle state.
 * https://www.w3.org/WAI/ARIA/apg/patterns/button/ */
const runtime = String.raw`(() => {
  const roots = 'svg[data-inkstick-interactive]:not([data-inkstick-interactive="sequence"])';
  const nodeSelector = '[data-svg-focus-node]';

  function initialize(root) {
    if (root.hasAttribute('data-svg-ready')) return;
    root.setAttribute('data-svg-ready', 'true');
    const inRoot = target => target.closest('svg') === root;
    const find = selector => Array.from(root.querySelectorAll(selector)).filter(inRoot);
    const elements = find(nodeSelector);
    const nodes = new Map(elements.map(element => [element.dataset.svgFocusNode, element]));
    const children = new Map();
    for (const [id, element] of nodes) {
      const parent = element.dataset.svgFocusParent;
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(id);
      element.setAttribute('tabindex', '0');
      element.setAttribute('role', 'button');
      element.setAttribute('aria-label', 'Focus ' + id);
      element.setAttribute('aria-pressed', 'false');
    }
    const edges = find('[data-svg-focus-owners]').map(element =>
      [element, JSON.parse(element.dataset.svgFocusOwners)]);
    const contexts = find('[data-svg-focus-context]').map(element =>
      [element, JSON.parse(element.dataset.svgFocusContext)]);
    let active;

    function clear() {
      active = undefined;
      for (const element of elements) {
        element.removeAttribute('data-svg-dimmed');
        element.setAttribute('aria-pressed', 'false');
      }
      for (const [element] of edges.concat(contexts)) element.removeAttribute('data-svg-dimmed');
    }

    function focus(id) {
      if (active === id) return clear();
      active = id;
      const selected = new Set([id]);
      for (const owner of selected) for (const child of children.get(owner) ?? []) selected.add(child);
      const visible = new Set(selected);
      for (const [element, owners] of edges) {
        const keep = owners.some(owner => selected.has(owner));
        element.setAttribute('data-svg-dimmed', String(!keep));
        if (keep) for (const owner of owners) visible.add(owner);
      }
      // Include enclosing frames for retained endpoints without traversing
      // any further relationships through those newly retained nodes.
      for (const owner of visible) {
        const parent = nodes.get(owner)?.dataset.svgFocusParent;
        if (parent) visible.add(parent);
      }
      for (const [owner, element] of nodes) {
        element.setAttribute('data-svg-dimmed', String(!visible.has(owner)));
        element.setAttribute('aria-pressed', String(owner === id));
      }
      for (const [element, owners] of contexts)
        element.setAttribute('data-svg-dimmed', String(!owners.some(owner => visible.has(owner))));
    }

    root.addEventListener('click', event => {
      const target = event.target;
      if (!inRoot(target)) return;
      const node = target.closest(nodeSelector) ?? nodes.get(target.closest('[data-port-owner]')?.dataset.portOwner);
      const link = target.closest('a');
      if (link && (!event.shiftKey || !node)) return;
      if (node) {
        if (link) event.preventDefault();
        focus(node.dataset.svgFocusNode);
      } else clear();
    });
    root.addEventListener('keydown', event => {
      const target = event.target;
      if (!inRoot(target)) return;
      if (event.key === 'Escape') return clear();
      const node = target.closest(nodeSelector);
      if (node && !target.closest('a') && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        if (!event.repeat) focus(node.dataset.svgFocusNode);
      }
    });
  }

  const initializeAll = () => document.querySelectorAll(roots).forEach(initialize);
  initializeAll();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initializeAll, { once:true });
})();`;

export function addGraphFocus(svg: string, family: GraphType): string {
  const scope = 'svg[data-inkstick-interactive]';
  const sheet = `<style>${scope} [data-svg-dimmed="true"]{opacity:0.3}` +
    `${scope} [data-svg-focus-node]{cursor:pointer}` +
    `${scope} [data-svg-focus-node]:focus-visible{outline:2px solid currentColor;outline-offset:3px}</style>`;
  return svg.replace(/^<svg\b[^>]*>/, opening => `${opening.slice(0,-1)} data-inkstick-interactive="${family}">${sheet}`)
    .replace(/<\/svg>(\s*)$/, (_whole, end: string) => `<script><![CDATA[${runtime}]]></script></svg>${end}`);
}
