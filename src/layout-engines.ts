/** Presentation providers consume measured geometry independently of the
 * drawing style and the diagram's semantic edition. */
export const bundledGraphLayoutEngines = ['elk', 'graphviz'] as const;
export const graphLayoutEngines = [...bundledGraphLayoutEngines, 'smetana'] as const;
export type GraphLayoutEngine = (typeof graphLayoutEngines)[number];
