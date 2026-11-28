import type { UmlModelIdentity } from '../semantic/ownership.js';
import type { FumlRuntimeIdentity, FumlValue } from './fuml-values.js';

export type FumlActivityToken =
  | {
      readonly id: string;
      readonly kind: 'ObjectToken' | 'ControlToken';
      readonly value: FumlValue | null;
      readonly holder: UmlModelIdentity | null;
    }
  | {
      readonly id: string;
      readonly kind: 'ForkedToken';
      readonly value: FumlValue | null;
      readonly holder: UmlModelIdentity | null;
      readonly baseToken: string;
      readonly remainingOffersCount: number;
      readonly baseTokenIsWithdrawn: boolean;
    };
export interface FumlActivityActivationGroup {
  readonly activityExecution: FumlRuntimeIdentity;
  readonly nodeActivations: readonly {
    readonly node: UmlModelIdentity;
    readonly running: boolean;
    readonly offeredTokenCount?: number;
    readonly heldTokens: readonly string[];
  }[];
  readonly edgeInstances: readonly {
    readonly edge: UmlModelIdentity;
    readonly source: UmlModelIdentity;
    readonly target: UmlModelIdentity;
    readonly offers: readonly { readonly offeredTokens: readonly string[] }[];
  }[];
  readonly tokens: readonly FumlActivityToken[];
}
