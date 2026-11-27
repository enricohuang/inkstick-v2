import { immutableData } from './immutable.js';
import { projectNativeProfileLibraries } from './profile-library.js';

export const nativeExpandedProfileTargets = immutableData([
  'Class', 'Property', 'Interface', 'Operation', 'Parameter', 'DataType',
  'Enumeration', 'Association', 'Activity', 'StateMachine', 'State',
  'Transition', 'Interaction', 'Lifeline', 'Message',
] as const);
export type NativeExpandedProfileTarget = typeof nativeExpandedProfileTargets[number];

export function nativeExpandedProfileLibraries() {
  return projectNativeProfileLibraries(nativeExpandedProfileTargets);
}
