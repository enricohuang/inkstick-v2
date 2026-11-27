import { NativeProfileCaptions, type NativeProfileDisplay } from './profile-captions.js';
import type { UmlModelDocument, UmlProfileIdentity } from './resources.js';

/** Compose captions from selected native applications and keep their binding identities. */
export function nativeViewProfileCaptions(
  document: UmlModelDocument,
  options: {
    readonly profileDisplay?: NativeProfileDisplay;
    readonly maxReferenceFacts?: number;
  },
  spend: (amount?: number) => void,
  maxSteps: number,
) {
  if (options.profileDisplay === undefined) return undefined;
  const captions = new NativeProfileCaptions(document, options.profileDisplay, {
    maxReferenceFacts: options.maxReferenceFacts,
    maxSteps,
    consumeWork: () => spend(),
  });
  return {
    bindings: captions.bindings,
    label(
      base: UmlProfileIdentity,
      presentationId: string,
      occurrenceId: string,
      value: string,
      memberKey?: string,
    ) {
      const labels = captions.captions(base, presentationId, occurrenceId, memberKey).map((c) => c.label);
      for (const label of labels) spend(label.length + 1);
      return labels.length ? [...labels, value].filter((v) => v !== '').join('\n') : value;
    },
  };
}
