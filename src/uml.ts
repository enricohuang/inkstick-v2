/** UML edition used when an authored diagram leaves it unspecified. */
export const supportedUmlVersions = ['2.5.1'] as const;
export type SupportedUmlVersion = typeof supportedUmlVersions[number];
export const defaultUmlVersion: SupportedUmlVersion = '2.5.1';
