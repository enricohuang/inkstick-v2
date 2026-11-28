import { escapeXml } from './text.js';

/** PlantUML Interactive SVG, “On Sequence diagrams”, offers participant
 * following as a browser control. Reuse the painted initial headings.
 * SVG 2 §8 maps y coordinates between the drawing and the scrollport.
 * https://plantuml.com/svg#interactive-svg
 * https://www.w3.org/TR/SVG2/coords.html
 * https://www.w3.org/WAI/ARIA/apg/patterns/button/ */
const runtime = String.raw`(() => {
  const roots = 'svg[data-inkstick-interactive="sequence"]';
  const namespace = 'http://www.w3.org/2000/svg';
  function element(name, attributes) {
    const result = document.createElementNS(namespace, name);
    for (const [key, value] of Object.entries(attributes)) result.setAttribute(key, value);
    return result;
  }

  function scrollport(root) {
    let top = 0, bottom = window.innerHeight;
    for (let parent = root.parentElement; parent; parent = parent.parentElement) {
      const clips = parent.localName === 'svg' ||
        (/^(auto|scroll|hidden|clip)$/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight);
      if (!clips || parent === document.scrollingElement) continue;
      const bounds = parent.getBoundingClientRect();
      const contentTop = bounds.top + parent.clientTop;
      top = Math.max(top, contentTop);
      bottom = Math.min(bottom, parent.localName === 'svg' ? bounds.bottom : contentTop + parent.clientHeight);
    }
    return {top, bottom};
  }

  function initialize(root) {
    if (root.hasAttribute('data-svg-ready')) return;
    root.setAttribute('data-svg-ready', 'true');
    const headers = Array.from(root.querySelectorAll('[data-svg-header-initial]')).filter(header => header.closest('svg') === root);
    if (!headers.length) return;
    const boxes = headers.map(header => header.getBBox());
    const left = Math.min(...boxes.map(box => box.x)), right = Math.max(...boxes.map(box => box.x + box.width));
    const top = Math.min(...boxes.map(box => box.y)), bottom = Math.max(...boxes.map(box => box.y + box.height));
    const body = headers[0].parentNode;
    const background = Array.from(root.children).find(child => child.localName === 'rect' && child.getAttribute('width') === '100%');
    const paper = background?.getAttribute('fill') ?? 'white', ink = root.dataset.svgForeground ?? 'black';
    const floating = element('g', {'data-svg-floating-header':'true', display:'none', 'aria-hidden':'true'});
    floating.append(element('rect', {x:left-6, y:top-6, width:right-left+12, height:bottom-top+12, fill:paper, 'fill-opacity':.95}));
    for (const header of headers) {
      const copy = header.cloneNode(true);
      copy.removeAttribute('data-svg-header');
      copy.removeAttribute('data-svg-header-initial');
      copy.setAttribute('data-svg-header-copy','true');
      for (const link of copy.querySelectorAll('a')) link.setAttribute('tabindex','-1');
      floating.append(copy);
    }
    body.append(floating);

    const pin = element('g', {'data-svg-pin':'true', role:'button', tabindex:'0',
      'aria-label':'Follow participant headers', 'aria-pressed':'false'});
    const title = element('title', {});
    title.textContent = 'Follow participant headers';
    pin.append(title, element('rect', {width:18,height:18,rx:3,fill:paper,stroke:ink}),
      element('path', {d:'M 9 14 V 4 M 4 9 L 9 4 L 14 9',fill:'none',stroke:ink,'stroke-width':1.5}));
    body.append(pin);

    let enabled = false, pending = false;
    function update() {
      pending = false;
      if (!root.isConnected) {
        window.removeEventListener('scroll', schedule, true);
        window.removeEventListener('resize', schedule);
        return;
      }
      const matrix = body.getScreenCTM(), rootMatrix = root.getScreenCTM();
      if (!matrix || !rootMatrix || !matrix.d) return;
      const natural = new DOMPoint(left, top).matrixTransform(matrix);
      const viewport = scrollport(root);
      const end = Math.min(viewport.bottom, root.getBoundingClientRect().bottom);
      const scale = Math.abs(matrix.d);
      const show = enabled && natural.y < viewport.top && end > viewport.top + (bottom - top + 12) * scale;
      floating.setAttribute('display', show ? 'inline' : 'none');
      const inverse = matrix.inverse(), headerY = show ? viewport.top + 6 * scale : natural.y;
      if (show) {
        const shifted = new DOMPoint(natural.x, headerY).matrixTransform(inverse);
        floating.setAttribute('transform', 'translate(' + (shifted.x-left) + ' ' + (shifted.y-top) + ')');
      }
      const box = root.viewBox.baseVal;
      const rightEdge = new DOMPoint(box.x + box.width - 26, 0).matrixTransform(rootMatrix);
      const control = new DOMPoint(rightEdge.x, headerY).matrixTransform(inverse);
      pin.setAttribute('transform', 'translate(' + control.x + ' ' + control.y + ')');
    }
    function schedule() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(update);
    }
    function enable(next) {
      enabled = next;
      pin.setAttribute('aria-pressed', String(enabled));
      update();
    }
    pin.addEventListener('click', () => enable(!enabled));
    pin.addEventListener('keydown', event => {
      if (event.key === 'Escape') enable(false);
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) enable(!enabled);
      }
    });
    window.addEventListener('scroll', schedule, {capture:true,passive:true});
    window.addEventListener('resize', schedule);
    update();
  }

  const initializeAll = () => document.querySelectorAll(roots).forEach(initialize);
  initializeAll();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initializeAll, {once:true});
})();`;

export function addSequenceHeaderFollow(svg: string, ink: string): string {
  const scope = 'svg[data-inkstick-interactive="sequence"]';
  const pin = '[data-svg-pin]';
  const style = `<style>${scope} ${pin}{opacity:0;cursor:pointer}` +
    `${scope}:hover ${pin},${scope} ${pin}:focus-visible,${scope} ${pin}[aria-pressed="true"]{opacity:1}</style>`;
  const attributes = ` data-inkstick-interactive="sequence" data-svg-foreground="${escapeXml(ink)}"`;
  return svg.replace(/^<svg\b[^>]*>/, opening => `${opening.slice(0,-1)}${attributes}>${style}`)
    .replace(/<\/svg>(\s*)$/, (_whole, end: string) => `<script><![CDATA[${runtime}]]></script></svg>${end}`);
}
