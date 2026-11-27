import { z } from 'zod';
import { getUmlMetamodelCatalog } from './catalog.js';
import { NativeProfileApplicationIndex } from './profile-applications.js';
import { NativeProfileXmiWriter, importProfileXmi, type PendingProfileXmi } from './profile-xmi.js';
import { profileXmiWork, completeProfileApplications, expandedProfileImport } from './profile-xmi-work.js';
import {
  semanticResourceUriSchema,
  semanticAtomSchema,
  type UmlModelDocument,
  type SemanticDiagnostic,
} from './resources.js';
import type { NativeXmiPreservation } from './xmi-types.js';
import type { UmlDiagramXmiExportOptions, UmlDiagramXmiImportOptions } from './diagram-xmi-types.js';
import { xmiError } from './xmi-xml.js';

const identity = z.strictObject({
  resource: semanticResourceUriSchema,
  ref: z.string().min(1),
});
export const diagramProfilePreservationSchema = z.strictObject({
  version: z.union([z.literal(1), z.literal(2)]),
  values: z.array(
    z.strictObject({
      instance: identity,
      property: identity,
      values: z.array(semanticAtomSchema),
      reason: z.enum(['reference-spelling', 'real-approximation']),
    }),
  ),
  order: z.strictObject({
    instances: z.array(identity),
    bindings: z.array(identity),
    tags: z.array(z.strictObject({ instance: identity, properties: z.array(identity) })),
  }),
});
export interface DiagramProfilePreservation {
  readonly version: 1 | 2;
  readonly values: NonNullable<NativeXmiPreservation['profileValues']>;
  readonly order: NonNullable<NativeXmiPreservation['profileOrder']>;
}
export interface DiagramProfileWorkReport {
  readonly maxSteps: number;
  readonly usedSteps: number;
}
type ProfileOptions = Pick<
  UmlDiagramXmiImportOptions,
  'diagramProfiles' | 'expandedProfiles' | 'maxProfileSteps' | 'completeApplications'
>;
export function diagramProfileMode(options: ProfileOptions): boolean {
  if (options.diagramProfiles !== undefined && options.diagramProfiles !== true)
    xmiError(
      'malformed-transport',
      'diagram-profile-mode',
      'diagramProfiles must be explicit true or omitted.',
      '/options/diagramProfiles',
    );
  if (
    options.diagramProfiles !== true &&
    (options.expandedProfiles !== undefined ||
      options.maxProfileSteps !== undefined ||
      options.completeApplications !== undefined)
  )
    xmiError(
      'unsupported-capability',
      'profile-xmi-option-scope',
      'Native profile options require diagramProfiles:true for configured diagram XML.',
      '/options/diagramProfiles',
    );
  return options.diagramProfiles === true;
}

// Primary UMLDI import uses qualified storage names. Profile denotations
// use native UML field names to interpret the exact same properties.
function profileModel(
  model: UmlModelDocument,
  spend: (id: { resource: string; ref: string }) => void,
): UmlModelDocument {
  const catalog = getUmlMetamodelCatalog('2.5.1'),
    prefix = 'http://www.omg.org/spec/UML/20161101/UML.xmi#';
  return {
    ...model,
    resources: model.resources.map((r) => ({
      ...r,
      elements: r.elements.map((e) => {
        const id = { resource: r.uri, ref: e.id };
        spend(id);
        const properties: Record<string, (typeof e.properties)[string]> = {};
        for (const [raw, values] of Object.entries(e.properties)) {
          spend(id);
          const name = raw.startsWith(prefix) ? catalog.propertyById(raw.slice(prefix.length)).name : raw;
          if (Object.hasOwn(properties, name))
            xmiError(
              'unsupported-capability',
              'diagram-profile-field-ambiguity',
              'Two native fields have the same profile-analysis spelling.',
              '/model/resources',
            );
          properties[name] = values;
        }
        return { ...e, properties };
      }),
    })),
  };
}

// UML 2.5.1 §§B.2.6 and 12.4.9 make stereotype applications model
// objects. Reuse the native XMI writer so a v2 instance emits only its
// selected base Property, independent of the diagram's visual role.
export class DiagramProfileXmiWriter {
  readonly work;
  readonly writer?: NativeProfileXmiWriter;
  readonly instances;
  readonly namespaces: Readonly<Record<string, string>>;
  constructor(
    readonly model: UmlModelDocument,
    options: UmlDiagramXmiExportOptions,
    diagnostics: SemanticDiagnostic[],
    configuredNamespaces: readonly string[],
  ) {
    this.work = profileXmiWork(true, options.maxProfileSteps)!;
    const normalized = profileModel(model, this.work.spend),
      complete = completeProfileApplications(options.completeApplications),
      index = new NativeProfileApplicationIndex(normalized, {
        maxSteps: this.work.maxSteps,
        consumeWork: this.work.spend,
        completeApplications: complete,
      });
    index.assertApplications();
    if (model.profileData)
      this.writer = new NativeProfileXmiWriter(
        normalized,
        {
          profile: 'uml-2.5.1-xmi-2.5-ptc-2014-09-21',
          lossMode: options.lossMode,
          limits: options.limits,
          maxProfileSteps: options.maxProfileSteps,
          completeApplications: complete,
        },
        diagnostics,
        { index, work: this.work },
      );
    this.namespaces = this.writer?.namespaces ?? {};
    for (const definition of index.definitions.profiles())
      if (configuredNamespaces.includes(definition.namespace))
        xmiError(
          'migration-loss',
          'diagram-profile-namespace',
          'The Profile namespace collides with a configured native/diagram namespace.',
          '/profileData',
        );
    this.instances = model.profileData?.instances ?? [];
  }
  write(...args: Parameters<NativeProfileXmiWriter['write']>): void {
    this.writer?.write(...args);
  }
  preservation(): DiagramProfilePreservation | undefined {
    const data = this.model.profileData;
    if (!data) return undefined;
    return {
      version: data.version,
      values: this.writer?.values ?? [],
      order: {
        instances: data.instances.map((s) => ({ resource: s.resource, ref: s.id })),
        bindings: data.bindings.map((b) => b.application),
        tags: data.instances.map((s) => ({
          instance: { resource: s.resource, ref: s.id },
          properties: s.values.map((v) => v.property),
        })),
      },
    };
  }
  snapshot(): DiagramProfileWorkReport {
    return { maxSteps: this.work.maxSteps, usedSteps: this.work.usedSteps };
  }
}

export class DiagramProfileXmiReader {
  readonly work;
  readonly expanded: boolean;
  readonly complete: boolean;
  readonly pending: PendingProfileXmi[] = [];
  constructor(
    options: UmlDiagramXmiImportOptions,
    readonly preserved: DiagramProfilePreservation | undefined,
  ) {
    this.expanded = expandedProfileImport(options.expandedProfiles, preserved?.version === 2 ? 2 : undefined);
    this.complete = completeProfileApplications(options.completeApplications);
    this.work = profileXmiWork(true, options.maxProfileSteps)!;
  }
  finish(model: UmlModelDocument): {
    model: UmlModelDocument;
    origins: ReturnType<typeof importProfileXmi>['origins'];
    diagnostics: SemanticDiagnostic[];
  } {
    if (
      !this.pending.length &&
      !this.preserved &&
      !model.resources.some((r) => r.elements.some((e) => e.metaclass === 'ProfileApplication')) &&
      !(this.complete && this.expanded)
    )
      return { model: profileModel(model, this.work.spend), origins: [], diagnostics: [] };
    const normalized = profileModel(model, this.work.spend),
      result = importProfileXmi(
        normalized,
        this.pending,
        this.preserved
          ? { profileValues: this.preserved.values, profileOrder: this.preserved.order }
          : undefined,
        {
          expandedProfiles: this.expanded,
          work: this.work,
          completeApplications: this.complete,
        },
      );
    return {
      model: result.model,
      origins: result.origins,
      diagnostics: result.diagnostics,
    };
  }
  snapshot(): DiagramProfileWorkReport {
    return { maxSteps: this.work.maxSteps, usedSteps: this.work.usedSteps };
  }
}
