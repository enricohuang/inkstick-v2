export const graphTypes = ['class', 'object', 'component', 'composite-structure', 'package', 'deployment', 'use-case', 'profile', 'activity', 'state', 'communication', 'interaction-overview', 'flowchart'] as const;
export const diagramTypes = [...graphTypes, 'sequence', 'timing'] as const;
