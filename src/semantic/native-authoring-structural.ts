import { z } from 'zod';
import {
  NativeAuthoringContext,
  authoringReferenceSchema,
  type AuthoringNode,
} from './native-authoring-context.js';
import {
  named,
  visibility,
  classifier,
  scalarKeys,
  authorClassifierMembers,
} from './native-authoring-members.js';

import { authorNativeTemplateBinding } from './native-authoring-templates.js';
import { authorNativeTiming, nativeTimingAuthoringKinds } from './native-authoring-timing.js';
import { authorNativeInteraction } from './native-authoring-interaction.js';
import { authorNativeAnyReceiveEvent, authorNativeStateMachine } from './native-authoring-state.js';
import { authorNativeActivity } from './native-authoring-activity.js';
import { authorNativeProfileApplication } from './native-authoring-profile-applications.js';
import { authorNativeProfile } from './native-authoring-profiles.js';
import { authorNativeAssociation } from './native-authoring-associations.js';

const packageSchema = z.strictObject({
  ...named,
  kind: z.literal('package'),
  visibility,
  declarations: z.array(z.unknown()).max(10000).optional(),
});
const generalization = z.strictObject({
  ...named,
  kind: z.literal('generalization'),
  specific: authoringReferenceSchema,
  general: authoringReferenceSchema,
});
const realization = z.strictObject({
  ...named,
  kind: z.literal('interface-realization'),
  implementing: authoringReferenceSchema,
  contract: authoringReferenceSchema,
});
const future = new Set([
  'template',
  'sequence', 'timing',
]);
export function authorNativeStructuralDeclarations(
  c: NativeAuthoringContext,
  input: readonly unknown[],
  owner: AuthoringNode,
  scope: readonly string[] = [],
  path = '/declarations',
) {
  for (const [i, raw] of input.entries()) {
    c.spend();
    const p = path + '/' + i,
      kind = raw && typeof raw === 'object' ? (raw as { kind?: unknown }).kind : undefined;
    if (typeof kind !== 'string')
      c.fail(
        'malformed-transport',
        'native-authoring-kind',
        p + '/kind',
        'A declaration needs an explicit supported kind.',
      );
    if (future.has(kind))
      c.fail(
        'unsupported-capability',
        'native-authoring-kind-unavailable',
        p + '/kind',
        'Recognized native authoring family ' +
          kind +
          ' is outside the current builder foundation.',
      );
    if (nativeTimingAuthoringKinds.has(kind)) {
      authorNativeTiming(c, raw, owner, scope, p);
    } else if (kind === 'package') {
      const s = c.parse(packageSchema, raw, p),
        n = c.declare(scope, s.alias, 'Package', p, s.source);
      c.scalar(n, s, ['name', 'visibility']);
      c.attach(owner, 'packagedElement', n);
      authorNativeStructuralDeclarations(
        c,
        s.declarations ?? [],
        n,
        [...scope, s.alias],
        p + '/declarations',
      );
    } else if (
      ['class', 'interface', 'datatype', 'primitive-type', 'enumeration'].includes(kind)
    ) {
      const s = c.parse(classifier, raw, p),
        metaclass = {
          class: 'Class',
          interface: 'Interface',
          datatype: 'DataType',
          'primitive-type': 'PrimitiveType',
          enumeration: 'Enumeration',
        }[s.kind],
        n = c.declare(scope, s.alias, metaclass, p, s.source),
        full = [...scope, s.alias];
      c.scalar(n, s, scalarKeys);
      c.attach(owner, 'packagedElement', n);
      authorClassifierMembers(c, n, full, s, p);
    } else if (kind === 'association' || kind === 'association-class') {
      authorNativeAssociation(c, raw, owner, scope, p, kind);
    } else if (kind === 'interaction') {
      authorNativeInteraction(c, raw, owner, scope, p);
    } else if (kind === 'state-machine' || kind === 'protocol-state-machine') {
      authorNativeStateMachine(c, raw, owner, scope, p);
    } else if (kind === 'any-receive-event') {
      authorNativeAnyReceiveEvent(c, raw, owner, scope, p);
    } else if (kind === 'activity') {
      authorNativeActivity(c, raw, owner, scope, p);
    } else if (kind === 'profile-application') {
      authorNativeProfileApplication(c, raw, scope, p);
    } else if (kind === 'profile') {
      // Top-level Profiles have their own namespace and resource root.
      authorNativeProfile(c, raw, scope, p, scope.length ? owner : undefined);
    } else if (kind === 'template-binding') {
      authorNativeTemplateBinding(c, raw, scope, p);
    // UML 2.5.1 §9.2.3.2 distinguishes the specific owner from the
    // general target. A qualified forward reference retains those roles.
    } else if (kind === 'generalization') {
      const s = c.parse(generalization, raw, p),
        n = c.declare(scope, s.alias, 'Generalization', p, s.source);
      c.scalar(n, s, ['name']);
      c.pending.push(() => {
        const specific = c.resolve(s.specific, scope, p + '/specific', 'Classifier'),
          general = c.resolve(s.general, scope, p + '/general', 'Classifier');
        c.attach(c.authored(specific, p + '/specific'), 'generalization', n);
        n.properties.general = [c.ref(general.element)];
      });
    } else if (kind === 'interface-realization') {
      const s = c.parse(realization, raw, p),
        n = c.declare(scope, s.alias, 'InterfaceRealization', p, s.source);
      c.scalar(n, s, ['name']);
      c.pending.push(() => {
        const implementing = c.resolve(
            s.implementing,
            scope,
            p + '/implementing',
            'BehavioredClassifier',
          ),
          contract = c.resolve(s.contract, scope, p + '/contract', 'Interface');
        c.attach(c.authored(implementing, p + '/implementing'), 'interfaceRealization', n);
        n.properties.implementingClassifier = [c.ref(implementing.element)];
        n.properties.contract = [c.ref(contract.element)];
      });
    } else
      c.fail(
        'malformed-transport',
        'native-authoring-kind',
        p + '/kind',
        'Unknown authoring declaration kind ' + kind + '.',
      );
  }
}
