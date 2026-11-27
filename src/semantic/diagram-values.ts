import { getUmlDiagramInterchangeCatalog, type UmlDiagramInterchangeCatalog } from './diagram-catalog.js';
import {
  MetamodelSourceGraphError,
  type MetamodelSourceIdentity,
  type QualifiedMetamodelProperty,
} from './metamodel-source-graph.js';
import {
  diagramPropertyKey,
  diagramPointer,
  parseUmlDiagramAtom,
  type UmlDiagramAtom,
  type UmlDiagramDataValue,
} from './diagram-resources.js';
import { nativeRealValueKey } from './properties.js';
import { SemanticDataError, type SemanticDiagnostic, type UmlModelAtom } from './resources.js';
import { immutableData } from './immutable.js';

export interface DiagramValueContext {
  spend(path: string): void;
  issue(code: string, message: string, path: string, category?: SemanticDiagnostic['category']): void;
  reference(
    atom: Extract<UmlModelAtom, { ref: string }>,
    required: MetamodelSourceIdentity,
    path: string,
  ): string | undefined;
  readonly maxDepth: number;
}
const DC = 'http://www.omg.org/spec/DD/20131001/DC.xmi';
export const isDiagramDataValue = (atom: UmlDiagramAtom): atom is UmlDiagramDataValue =>
  !!atom && typeof atom === 'object' && 'datatype' in atom;
export function diagramDefaultValue(
  p: QualifiedMetamodelProperty,
  c: UmlDiagramInterchangeCatalog,
): readonly UmlDiagramAtom[] | undefined {
  const d = p.declaredDefault;
  if (!d) return;
  switch (d.kind) {
    case 'LiteralBoolean':
      return [d.value === 'true'];
    case 'LiteralInteger':
      return [{ integer: d.value ?? '0' }];
    case 'LiteralUnlimitedNatural':
      return d.value === '*' ? [{ unlimited: '*' }] : [{ integer: d.value ?? '0' }];
    case 'LiteralReal':
      return d.value === null ? undefined : [{ real: d.value }];
    case 'LiteralString':
      return d.value === null ? undefined : [d.value];
    case 'InstanceValue': {
      const id = d.references.instance?.[0];
      if (id) {
        const literal = c.definition(id).definition;
        if (literal.kind === 'EnumerationLiteral' && literal.facts?.name !== undefined)
          return [literal.facts.name];
      }
      return;
    }
  }
}
/** Shared exact stored-value contracts for diagram fields and inline DC values. */
export class DiagramValueCodec {
  readonly catalog: UmlDiagramInterchangeCatalog;
  #fields = new Map<string, readonly QualifiedMetamodelProperty[]>();
  constructor(catalog = getUmlDiagramInterchangeCatalog()) {
    this.catalog = catalog;
  }
  fields(type: MetamodelSourceIdentity, associationEnds = true): readonly QualifiedMetamodelProperty[] {
    const key = diagramPropertyKey(type) + '|' + associationEnds;
    let result = this.#fields.get(key);
    if (!result) {
      result = immutableData([
        ...new Map(
          [
            ...this.catalog.properties(type),
            ...(associationEnds ? this.catalog.associationEnds(type) : []),
          ].map((p) => [diagramPropertyKey(p.identity), p]),
        ).values(),
      ]);
      this.#fields.set(key, result);
    }
    return result;
  }
  namedFields(type: MetamodelSourceIdentity, name: string): readonly QualifiedMetamodelProperty[] {
    const owned = this.fields(type, false).filter((p) => p.name === name);
    return immutableData(owned.length ? owned : this.fields(type, true).filter((p) => p.name === name));
  }
  stored(
    type: MetamodelSourceIdentity,
    properties: Readonly<Record<string, readonly UmlDiagramAtom[]>>,
    path: string,
    ctx: DiagramValueContext,
    associationEnds = true,
  ): ReadonlyMap<
    string,
    { property: QualifiedMetamodelProperty; values: readonly UmlDiagramAtom[]; path: string }
  > {
    const allowed = new Map(
        this.fields(type, associationEnds).map((p) => [diagramPropertyKey(p.identity), p]),
      ),
      result = new Map<
        string,
        { property: QualifiedMetamodelProperty; values: readonly UmlDiagramAtom[]; path: string }
      >();
    for (const [raw, values] of Object.entries(properties)) {
      const at = path + '/' + diagramPointer(raw);
      ctx.spend(at);
      let p: QualifiedMetamodelProperty;
      try {
        if (!raw.includes('#'))
          throw new MetamodelSourceGraphError(
            'invalid-reference',
            'Canonical diagram fields require qualified native property URIs.',
          );
        p = this.catalog.propertyById(raw);
      } catch (e) {
        if (!(e instanceof MetamodelSourceGraphError)) throw e;
        ctx.issue('diagram-property-unavailable', e.message, at, 'unsupported-capability');
        continue;
      }
      const key = diagramPropertyKey(p.identity);
      if (!allowed.has(key)) {
        ctx.issue(
          'diagram-property-not-applicable',
          'The property is hidden,redefined or not applicable to this native metaclass.',
          at,
          'unsupported-capability',
        );
        continue;
      }
      if (result.has(key)) {
        ctx.issue('duplicate-diagram-property', 'Equivalent spellings repeat the same native field.', at);
        continue;
      }
      result.set(key, { property: allowed.get(key)!, values, path: at });
    }
    return result;
  }
  collection(
    p: QualifiedMetamodelProperty,
    values: readonly UmlDiagramAtom[],
    path: string,
    ctx: DiagramValueContext,
    depth = 0,
    checkBounds = true,
  ): readonly (string | undefined)[] {
    ctx.spend(path);
    if (checkBounds && (values.length < p.lower || (p.upper !== '*' && values.length > p.upper)))
      ctx.issue(
        'diagram-property-cardinality',
        'The native field requires ' + p.lower + '..' + p.upper + ' values;received ' + values.length + '.',
        path,
      );
    // Check uniqueness with the typed equality key so exact equivalent decimal
    // spellings compare equally without rounding through JavaScript Number.
    const seen = new Set<string>();
    return values.map((value, i) => {
      const key = this.key(value, p.type, path + '/' + i, ctx, depth);
      if (key !== undefined) {
        if (p.unique && seen.has(key))
          ctx.issue(
            'diagram-property-unique',
            'This native collection repeats an equal value.',
            path + '/' + i,
          );
        seen.add(key);
      }
      return key;
    });
  }
  key(
    atom: UmlDiagramAtom,
    type: MetamodelSourceIdentity | undefined,
    path: string,
    ctx: DiagramValueContext,
    depth = 0,
  ): string | undefined {
    ctx.spend(path);
    if (depth > ctx.maxDepth)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'diagram-value-depth-exhausted',
          path,
          message: 'Inline data exceeded its ' + ctx.maxDepth + '-level budget.',
          hint: 'Use a larger positive data-depth budget or a smaller value.',
        },
      ]);
    if (!type) {
      ctx.issue(
        'diagram-property-type-unavailable',
        'The native field has no implemented Type metadata.',
        path,
        'unsupported-capability',
      );
      return;
    }
    const meta = this.catalog.definition(type).definition,
      bad = () => {
        ctx.issue(
          'diagram-property-type',
          'The value does not have native Type ' + diagramPropertyKey(type) + '.',
          path,
        );
        return undefined;
      };
    if (
      meta.kind === 'PrimitiveType' &&
      [
        'http://www.omg.org/spec/UML/20131001/PrimitiveTypes.xmi',
        'http://www.omg.org/spec/UML/20161101/PrimitiveTypes.xmi',
      ].includes(type.source)
    ) {
      switch (type.ref) {
        case 'String':
          return typeof atom === 'string' ? JSON.stringify(['string', atom]) : bad();
        case 'Boolean':
          return typeof atom === 'boolean' ? 'boolean:' + atom : bad();
        case 'Integer':
          return atom && typeof atom === 'object' && 'integer' in atom
            ? 'integer:' + BigInt(atom.integer)
            : bad();
        case 'Real':
          return atom && typeof atom === 'object' && 'real' in atom
            ? 'real:' + nativeRealValueKey(atom.real)
            : bad();
        case 'UnlimitedNatural':
          if (atom && typeof atom === 'object' && 'unlimited' in atom) return 'unlimited:*';
          if (atom && typeof atom === 'object' && 'integer' in atom && BigInt(atom.integer) >= 0n)
            return 'natural:' + BigInt(atom.integer);
          return bad();
      }
    }
    if (meta.kind === 'Enumeration') {
      if (typeof atom !== 'string') return bad();
      const literal = this.catalog
        .definitions(type.source)
        .find(
          (e) =>
            e.definition.kind === 'EnumerationLiteral' &&
            e.definition.owner === type.ref &&
            e.definition.facts?.name === atom,
        );
      return literal ? JSON.stringify(['enum', type.source, type.ref, atom]) : bad();
    }
    if (meta.kind === 'Class')
      return atom && typeof atom === 'object' && 'ref' in atom ? ctx.reference(atom, type, path) : bad();
    if (
      meta.kind === 'DataType' &&
      type.source === DC &&
      ['Color', 'Point', 'Dimension', 'Bounds'].includes(type.ref)
    ) {
      if (!isDiagramDataValue(atom)) return bad();
      let actual: MetamodelSourceIdentity;
      try {
        actual = this.catalog.definition(atom.datatype).identity;
      } catch {
        ctx.issue(
          'diagram-datatype-unavailable',
          'The inline datatype has no selected source definition.',
          path,
          'unsupported-capability',
        );
        return;
      }
      if (diagramPropertyKey(actual) !== diagramPropertyKey(type)) return bad();
      const stored = this.stored(type, atom.properties, path + '/properties', ctx, false),
        keys: [string, readonly (string | undefined)[]][] = [],
        effective = new Map<string, readonly UmlDiagramAtom[]>();
      let valid = true;
      for (const p of this.fields(type, false)) {
        ctx.spend(path);
        const field = stored.get(diagramPropertyKey(p.identity)),
          values = field?.values ?? diagramDefaultValue(p, this.catalog) ?? [],
          fieldPath = field?.path ?? path + '/properties/' + diagramPointer(diagramPropertyKey(p.identity)),
          valueKeys = this.collection(p, values, fieldPath, ctx, depth + 1);
        if (valueKeys.some((k) => k === undefined) || values.length < p.lower) valid = false;
        keys.push([diagramPropertyKey(p.identity), p.ordered ? valueKeys : [...valueKeys].sort()]);
        effective.set(p.name, values);
      }
      // OMG DD 1.1 DC.xmi (20131001) constrains only the size fields of
      // Bounds and Dimension via non_negative_size and non_negative_dimension.
      // Point and Bounds coordinates can be negative.
      const nonnegative = (name: string) => {
        const v = effective.get(name)?.[0];
        if (v && typeof v === 'object' && 'real' in v && nativeRealValueKey(v.real).startsWith('-'))
          ctx.issue(
            type.ref === 'Bounds' ? 'Bounds-non_negative_size' : 'Dimension-non_negative_dimension',
            'DCsize values cannot be negative.',
            path + '/properties/' + diagramPointer(DC + '#' + type.ref + '-' + name),
          );
      };
      if (type.ref === 'Bounds' || type.ref === 'Dimension') {
        nonnegative('width');
        nonnegative('height');
      }
      // OMG DD 1.1 DC.xmi, Color-valid_rgb, defines the inclusive channel range.
      if (type.ref === 'Color')
        for (const name of ['red', 'green', 'blue']) {
          const v = effective.get(name)?.[0];
          if (
            v &&
            typeof v === 'object' &&
            'integer' in v &&
            (BigInt(v.integer) < 0n || BigInt(v.integer) > 255n)
          )
            ctx.issue(
              'Color-valid_rgb',
              'DC RGB channels require integers in0..255.',
              path + '/properties/' + diagramPointer(DC + '#Color-' + name),
            );
        }
      return valid
        ? JSON.stringify(['data', type.source, type.ref, keys.sort(([a], [b]) => a.localeCompare(b))])
        : undefined;
    }
    ctx.issue(
      'diagram-property-type-unavailable',
      'This native property Type needs an unimplemented value codec.',
      path,
      'unsupported-capability',
    );
    return;
  }
}
export interface UmlDiagramValueInspection {
  readonly status: 'partial' | 'rejected' | 'inconclusive';
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly key?: string;
  readonly fullModelValidation: false;
}
export function inspectUmlDiagramDataValue(
  input: unknown,
  options: { readonly maxSteps?: number; readonly maxDepth?: number } = {},
): UmlDiagramValueInspection {
  const diagnostics: SemanticDiagnostic[] = [];
  let steps = 0,
    key: string | undefined;
  const maxSteps = options.maxSteps ?? 100000,
    maxDepth = options.maxDepth ?? 64;
  try {
    if (!Number.isSafeInteger(maxSteps) || maxSteps <= 0 || !Number.isSafeInteger(maxDepth) || maxDepth <= 0)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-diagram-budget',
          path: '',
          message: 'Data budgets must be positive safe integers.',
          hint: 'Supply positive maxSteps/maxDepth.',
        },
      ]);
    const atom = parseUmlDiagramAtom(input);
    if (!isDiagramDataValue(atom))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'diagram-data-value-required',
          path: '',
          message: 'Use an explicit datatype/properties value.',
          hint: 'Use diagramDataValue.',
        },
      ]);
    const codec = new DiagramValueCodec();
    key = codec.key(atom, codec.catalog.definition(atom.datatype).identity, '', {
      maxDepth,
      spend(path) {
        if (++steps > maxSteps)
          throw new SemanticDataError([
            {
              severity: 'error',
              category: 'inconclusive',
              code: 'diagram-work-budget-exhausted',
              path,
              message: 'Diagram value work budget exhausted.',
              hint: 'Increase the positive work budget.',
            },
          ]);
      },
      issue(code, message, path, category = 'invalid-model') {
        diagnostics.push({
          severity: 'error',
          category,
          code,
          message,
          path,
          hint: 'Repair the exact typed data field.',
        });
      },
      reference() {
        return undefined;
      },
    });
  } catch (e) {
    key = undefined;
    if (e instanceof SemanticDataError) diagnostics.push(...e.diagnostics);
    else if (e instanceof MetamodelSourceGraphError)
      diagnostics.push({
        severity: 'error',
        category: 'unsupported-capability',
        code: e.code,
        path: '',
        message: e.message,
        hint: 'Use a selected native DCdatatype.',
      });
    else throw e;
  }
  return immutableData({
    status: diagnostics.some((d) => d.category === 'inconclusive')
      ? 'inconclusive'
      : diagnostics.length
        ? 'rejected'
        : 'partial',
    diagnostics,
    ...(key === undefined ? {} : { key }),
    fullModelValidation: false,
  });
}
