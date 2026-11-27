import { immutableData } from './immutable.js';
import { xmiError } from './xmi-xml.js';

// XMI 2.5 PTC ptc/2014-09-21 §7.11 permits the construct-specific xmiName
// tag used by the configured diagram profile.
export const umlDiagramXmiProfile = 'uml-2.5.1-umldi-dd-1.1-xmi-2.5-ptc-2014-09-21-diagram-name-tag' as const;
export const umlDiagramXmiConfiguration = immutableData({
  profile: umlDiagramXmiProfile,
  xmiNamespace: 'http://www.omg.org/spec/XMI/20131001',
  sourceUrl: 'https://www.omg.org/spec/XMI/2.5/Beta1/PDF',
  sourceSha256: '284be16a8103e575027e736af44cf1346f96a7abd669b6d37157b71ddc576a6e',
  publication: 'PTC2014-09-21;catalog2.5Beta1;convenience-clean',
  tags: [
    {
      property: { source: 'http://www.omg.org/spec/DD/20131001/DI.xmi', ref: 'Diagram-name' },
      tag: 'org.omg.xmi.xmiName',
      value: 'diagramName',
      scope: 'construct',
    },
  ],
});
export function requireDiagramXmiProfile(value: unknown): void {
  if (value !== umlDiagramXmiProfile)
    xmiError(
      'unsupported-capability',
      'diagram-xmi-profile-unavailable',
      'Select the explicit UML251/DD1.1/XMI2.5PTC configured diagram-name profile.',
      '/profile',
    );
}
export class DiagramXmiWork {
  readonly max: number;
  #n = 0;
  constructor(max = 100000) {
    this.max = max;
    if (!Number.isSafeInteger(max) || max <= 0)
      xmiError(
        'malformed-transport',
        'invalid-diagram-xmi-work-budget',
        'maxSteps must be a positive safe integer.',
      );
  }
  spend = () => {
    if (++this.#n > this.max)
      xmiError(
        'inconclusive',
        'diagram-xmi-work-exhausted',
        'Diagram XML work exhausted the shared positive budget.',
      );
  };
}
