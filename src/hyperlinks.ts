import { z } from 'zod';

interface LabelledLink {
  link: Hyperlink;
  label: string;
  end: number;
  empty?: boolean;
  literal?: { offset: number; message: string; hint: string };
}

export class HyperlinkError extends Error {
  constructor(message: string, readonly offset: number, readonly hint: string) { super(message); }
}

export function hasHyperlinkScheme(target: string): boolean {
  return /^[a-z][\w+.-]*:/i.test(target);
}

export function supportedHyperlinkTarget(href: string): boolean {
  const target = href.trim();
  return (!href || !!target) && !/[\u0000-\u001f\u007f]/.test(href) &&
    (!hasHyperlinkScheme(target) || /^(?:https?|mailto|ftp):/i.test(target) || /^latex:\/\/.+/i.test(target));
}

/** The base is a literal source snapshot. Absolute URLs retain the
 * authored URI, and the empty base suppresses inherited concatenation.
 * https://plantuml.com/link */
function composeTarget({ href, baseUrl }: { href?: string; baseUrl?: string }, topUrl?: string): string | undefined {
  const prefix = baseUrl ?? topUrl;
  return href && prefix && !hasHyperlinkScheme(href) ? prefix + href : href;
}

export function resolveHyperlinkTarget(link: Hyperlink, topUrl?: string): string | undefined {
  const composed = composeTarget(link, topUrl);
  // A relative prefix can produce a scheme when it meets the target.
  // Check the final URI before emitting an active SVG href.
  return composed && supportedHyperlinkTarget(composed) ? composed : undefined;
}

export const HyperlinkSchema = z.strictObject({
  href: z.string().min(1).max(8000).refine(supportedHyperlinkTarget,
    'Use HTTP(S), mailto, FTP, latex://anchor, a fragment or a relative document link.').optional(),
  tooltip: z.string().max(8000).optional(),
  baseUrl: z.string().max(8000).refine(supportedHyperlinkTarget, 'Use a supported hyperlink base URL.').optional(),
}).refine(link => link.href !== undefined || link.tooltip !== undefined, 'Supply a URL or tooltip.')
  .refine(link => {
    const { href, baseUrl } = link;
    if (!href || !baseUrl || !supportedHyperlinkTarget(href) || !supportedHyperlinkTarget(baseUrl)) return true;
    const composed = composeTarget(link);
    return composed === undefined || supportedHyperlinkTarget(composed);
  }, { path: ['href'], message: 'The base and relative target must compose a supported hyperlink.' })
  .meta({ id: 'Hyperlink', anyOf: [{ required: ['href'] }, { required: ['tooltip'] }] });
export type Hyperlink = z.infer<typeof HyperlinkSchema>;

function unquotedTooltip(body: string): { open: number; close: number } | undefined {
  const first = body.indexOf('{');
  const firstSpace = body.search(/\s/);
  const afterSpace = firstSpace < 0 ? -1 : body.slice(firstSpace).search(/\S/);
  const tokenEnd = afterSpace < 0 ? body.length : firstSpace + afterSpace;
  if (first >= 0 && first <= tokenEnd && body.endsWith('}'))
    return { open: first, close: body.length - 1 };

  let open = -1;
  for (let cursor = 0; cursor < body.length; cursor++) {
    if (body[cursor] === '{') open = cursor;
    if (body[cursor] !== '}') continue;
    if (open >= 0 && open <= tokenEnd && /\s/.test(body[cursor + 1] ?? ''))
      return { open, close: cursor };
    open = -1;
  }
}

/** PlantUML “Using Hyperlinks”, Format definition and Links contained
 * curly bracket sections, https://plantuml.com/link. */
export function parseInlineLink(source: string, start: number, brackets: 2 | 3 = 2): LabelledLink | undefined {
  const close = source.indexOf(brackets === 3 ? ']]]' : ']]', start + brackets);
  if (close < 0) return;
  const end = close + brackets;
  const raw = source.slice(start + brackets, close);
  const body = raw.trim();
  const literal = (offset: number, message: string, hint: string): LabelledLink => ({
    link: {}, label: '', end,
    literal: { offset: start + brackets + raw.search(/\S/) + offset, message, hint },
  });
  let href = '', tooltip: string | undefined, label = '';

  if (body.startsWith('"')) {
    const quote = body.indexOf('"', 1);
    if (quote < 0) return literal(0, 'Unclosed quoted link target.', 'Close the URL with a double quote before ]].');
    href = body.slice(1, quote);
    let next = quote + 1;
    if (body[next] === '{') {
      const brace = body.indexOf('}', next + 1);
      if (brace < 0 || body.slice(next + 1, brace).includes('{'))
        return literal(next, 'Invalid quoted-target tooltip.', 'Close a single tooltip with }. Place it immediately after the quoted URL.');
      tooltip = body.slice(next + 1, brace);
      next = brace + 1;
    }
    if (next < body.length && !/\s/.test(body[next]!))
      return literal(next, 'Unexpected text after a quoted link target.', 'Separate the display label from the URL or tooltip with a space.');
    label = body.slice(next).trimStart();
  } else {
    // A complete {tooltip} must touch a URL token and end at a label
    // boundary. Other braces belong to the literal target.
    const span = unquotedTooltip(body);
    if (span) {
      href = body.slice(0, span.open).trimEnd();
      tooltip = body.slice(span.open + 1, span.close);
      label = body.slice(span.close + 1).trimStart();
    } else {
      const boundary = body.search(/\s/);
      href = boundary < 0 ? body : body.slice(0, boundary);
      label = boundary < 0 ? '' : body.slice(boundary).trimStart();
    }
  }

  if (!supportedHyperlinkTarget(href))
    throw new HyperlinkError('This hyperlink target is not supported.', start,
      'Use HTTP(S), mailto, FTP, latex://anchor, a fragment or a relative document link.');
  return {
    link: {
      ...(href && { href }),
      ...(tooltip !== undefined && { tooltip: tooltip.replace(/\\n/g, '\n') }),
    },
    label, end, ...(!href && tooltip === undefined && !label && { empty: true }),
  };
}
