import { SemanticDataError } from './resources.js';

/** Work accounting belongs to host code. Model JSON stays passive. */
export type NativeWorkConsumer = () => void;

export function nativeWorkConsumer(input: unknown): NativeWorkConsumer | undefined {
  if (input === undefined) return undefined;
  if (typeof input !== 'function') {
    throw new SemanticDataError([{
      severity: 'error',
      category: 'malformed-transport',
      code: 'native-work-consumer-options',
      path: '/options/consumeWork',
      message: 'consumeWork must be a trusted host callback.',
      hint: 'Keep model JSON passive and supply a shared counter from host code or omit this option.',
    }]);
  }
  return input as NativeWorkConsumer;
}

/** Account for index preparation separately from identity-bearing query hooks. */
export function nativeIndexWorkConsumer(input: unknown): NativeWorkConsumer | undefined {
  if (input === undefined) return undefined;
  if (typeof input !== 'function') {
    throw new SemanticDataError([{
      severity: 'error',
      category: 'malformed-transport',
      code: 'native-index-work-consumer-options',
      path: '/options/consumeIndexWork',
      message: 'consumeIndexWork must be a trusted host callback.',
      hint: 'Keep model JSONpassive;host code supplies a shared counter or omits this option.',
    }]);
  }
  return input as NativeWorkConsumer;
}
