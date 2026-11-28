import { NativeValidationBudget } from './validation-work.js';
import { prepareNativeStaticValidationArtifacts } from './static-validation-artifacts.js';
import type { NativeStaticValidationOptions } from './static-validation.js';
/** Return the selected receipt and complete embedded validation artifacts. */
export function nativeStaticValidationTool(
  input: unknown,
  options: unknown,
  conflicts: readonly unknown[],
) {
  if (conflicts.some((v) => v !== undefined)) {
    const report = {
      format: 'inkstick.uml-static-validation',
      version: 1,
      status: 'unsupported',
      work: new NativeValidationBudget().snapshot(),
      fullModelValidation: false,
      diagnostics: [
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'native-static-validation-option-scope',
          path: '/options',
          message: 'staticValidation cannot be combined with legacy inspection options.',
          hint: 'Put selected validation options,including sourceName,inside staticValidation;use a separate request for other inspection modes.',
        },
      ],
    };
    return {
      isError: true,
      content: [{ type: 'text' as const, text: JSON.stringify({ report }) }],
      structuredContent: { report },
    };
  }
  const prepared = prepareNativeStaticValidationArtifacts(
    input,
    options as NativeStaticValidationOptions,
  );
  if (!('files' in prepared)) {
    const data = { report: prepared.report };
    return {
      isError: true,
      content: [{ type: 'text' as const, text: JSON.stringify(data) }],
      structuredContent: data,
    };
  }
  const manifestFile = prepared.files.find((f) => f.fileName === 'manifest.json')!,
    artifacts = prepared.files.map(({ fileName, mimeType, bytes, sha256 }) => ({
      fileName,
      mimeType,
      bytes,
      sha256,
      uri: `inkstick://static-validation/${manifestFile.sha256}/${fileName}`,
    }));
  const data = { report: prepared.report, manifest: prepared.manifest, artifacts };
  return {
    content: [
      { type: 'text' as const, text: JSON.stringify(data) },
      ...prepared.files.map((f, i) => ({
        type: 'resource' as const,
        resource: { uri: artifacts[i]!.uri, mimeType: f.mimeType, text: f.content },
      })),
    ],
    structuredContent: data,
  };
}
