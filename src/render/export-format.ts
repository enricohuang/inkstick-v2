export const exportFormats = ['svg', 'png'] as const;
export type ExportFormat = typeof exportFormats[number];
