import type { Message } from './model.js';

export function messageLifecycle(message: Message): 'create' | 'destroy' | undefined {
  return message.lifecycle ??
    (message.kind === 'create' || message.kind === 'destroy' ? message.kind : undefined);
}
