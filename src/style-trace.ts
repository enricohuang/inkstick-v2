import { AsyncLocalStorage } from 'node:async_hooks';
import type { StyleRule, StyleSelector } from './model.js';
import type { StyleEnvironment, StyleSubject } from './styles.js';

export interface StyleTraceContext {
  diagramType: string;
  colorScheme: string;
  subject: StyleSubject;
  matches: { index: number; selector: StyleSelector }[];
  matchesTruncated: boolean;
}

export interface StyleTrace {
  contexts: StyleTraceContext[];
  truncated: boolean;
}

interface Capture {
  trace: StyleTrace;
  seen: Set<string>;
}

const activeCapture = new AsyncLocalStorage<Capture>();

/** The receipt belongs to the supplied asynchronous operation. Nested
 * calls and unrelated documents resolve styles in their own scopes. */
export async function captureStyleTrace<T>(operation: () => T | Promise<T>): Promise<{ value: T; trace: StyleTrace }> {
  const capture: Capture = { trace: { contexts: [], truncated: false }, seen: new Set() };
  const value = await activeCapture.run(capture, operation);
  return { value, trace: capture.trace };
}

export function recordStyleSelection(diagram: StyleEnvironment, subject: StyleSubject, matches: readonly StyleRule[]): void {
  const capture = activeCapture.getStore();
  if (!capture) return;
  const indexed = new Map<StyleRule, number[]>();
  for (const [index, rule] of (diagram.styleRules ?? []).entries()) {
    const earlier = indexed.get(rule);
    if (earlier) earlier.push(index);
    else indexed.set(rule, [index]);
  }
  const context: StyleTraceContext = {
    diagramType: diagram.type, colorScheme: diagram.colorScheme ?? 'light',
    subject: structuredClone(subject),
    matches: matches.slice(0, 64).map(rule => ({
      index: indexed.get(rule)!.shift()!, selector: structuredClone(rule.selector),
    })),
    matchesTruncated: matches.length > 64,
  };
  // Repeating an identical match does not consume a new context. A
  // subject may legitimately appear in several schemes or rule sets.
  const key = JSON.stringify(context);
  if (capture.seen.has(key)) return;
  if (capture.trace.contexts.length >= 256) {
    capture.trace.truncated = true;
    return;
  }
  capture.seen.add(key);
  capture.trace.contexts.push(context);
}
