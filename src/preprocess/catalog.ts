import { posix } from 'node:path';
import { ExpressionFailure } from './expression-failure.js';
import type { IncludeResolver, IncludeSource } from './types.js';

export interface StandardLibraryInfo { readonly name: string; readonly version: string; readonly source: string }
export type StandardLibraryModules = Readonly<Record<string, Readonly<Record<string, Readonly<IncludeSource>>>>>;
export interface SourceCatalog {
  readonly themeNames: readonly string[];
  readonly standardLibraries: Readonly<Record<string, StandardLibraryInfo>>;
  readonly include: IncludeResolver;
  readonly standardLibraryModules?: StandardLibraryModules;
}
export type CatalogModule = string | Readonly<IncludeSource>;
export interface ThemeSource {
  readonly source: CatalogModule;
  readonly modules?: Readonly<Record<string, CatalogModule>>;
}
export interface StandardLibrarySource {
  readonly modules: Readonly<Record<string, CatalogModule>>;
  readonly version?: string;
  readonly source?: string;
}
export interface SourceCatalogOptions {
  readonly themes?: Readonly<Record<string, CatalogModule | ThemeSource>>;
  readonly themeModules?: Readonly<Record<string, CatalogModule>>;
  readonly standardLibraries?: Readonly<Record<string, StandardLibrarySource>>;
}

export const catalogLimits = Object.freeze({
  themes: 256, libraries: 256, modules: 1000, characters: 4_000_000, moduleCharacters: 200_000,
  nameCharacters: 8000, depth: 40, scanEntries: 10000, providers: 64,
});

export class CatalogError extends ExpressionFailure {
  constructor(message: string, readonly unsupported = false,
    hint = 'Supply a bounded source catalog, or an explicit file/HTTP include resolver for a theme location.') {
    super(message, 0, unsupported, hint);
  }
}

function record(value: unknown, subject: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new CatalogError(`${subject} requires an object.`);
  return value as Record<string, unknown>;
}

function name(value: unknown, subject: string): string {
  if (typeof value !== 'string' || !value || value.length > catalogLimits.nameCharacters || value.includes('\0'))
    throw new CatalogError(`${subject} requires 1–8000 characters without NUL.`);
  return value;
}

function portableMember(value: string): string {
  const member = posix.normalize(name(value, 'Catalog member name'));
  if (member === '.' || outsideCatalog(member)) throw new CatalogError('Catalog member paths must stay inside their namespace.');
  return member;
}

function outsideCatalog(member: string): boolean {
  return posix.isAbsolute(member) || member === '..' || member.startsWith('../');
}

const sharedTheme = '__shared__';
interface CatalogScope {
  kind: 'theme' | 'stdlib';
  name: string;
  members: ReadonlyMap<string, Readonly<IncludeSource>>;
}
interface CatalogAddress { scope: CatalogScope; member: string }

function sortedLibraries(libraries: ReadonlyMap<string, StandardLibraryInfo>): Readonly<Record<string, StandardLibraryInfo>> {
  return Object.freeze(Object.fromEntries([...libraries].sort(([a], [b]) => a.localeCompare(b, 'en'))));
}

/** PlantUML Preprocessing, “Including files” and “Standard Library”.
 * Relative paths follow the containing namespace. A lookup uses an
 * immutable bundle and retains the author's physical or virtual ID.
 * https://plantuml.com/preprocessing */
export function createMemorySourceCatalog(options: SourceCatalogOptions = {}): SourceCatalog {
  record(options, 'Source catalog');
  const scopes = new Map<string, CatalogScope>();
  const origins = new Map<string, CatalogAddress>();
  const original = new Map<string, string>();
  const themes: string[] = [];
  const libraries = new Map<string, StandardLibraryInfo>();
  const snapshots: Record<string, Readonly<Record<string, Readonly<IncludeSource>>>> = Object.create(null);
  let entries = 0, characters = 0;

  function capture(kind: CatalogScope['kind'], key: string, input: unknown) {
    const members = new Map<string, Readonly<IncludeSource>>();
    const scope = { kind, name: key, members };
    const prefix = `${kind}:///${encodeURIComponent(key)}/`;
    for (const [raw, value] of Object.entries(record(input, 'Catalog modules'))) {
      const member = portableMember(raw);
      const supplied = typeof value === 'string'
        ? { id: prefix + member.split('/').map(encodeURIComponent).join('/'), source: value }
        : record(value, 'Catalog module');
      const { source } = supplied;
      if (typeof source !== 'string' || typeof supplied.id !== 'string')
        throw new CatalogError('Catalog modules require source strings and stable string IDs.');
      const id = name(supplied.id, 'Catalog source ID');
      if (source.length > catalogLimits.moduleCharacters) throw new CatalogError('Catalog module exceeds 200000 characters.', true);
      characters += raw.length + id.length + (original.has(id) ? 0 : source.length);
      if (++entries > catalogLimits.modules || characters > catalogLimits.characters)
        throw new CatalogError('Source catalog exceeds 1000 modules or 4000000 characters.', true);
      if (members.has(member)) throw new CatalogError(`Duplicate normalized catalog member ${member}.`);
      if (original.has(id) && original.get(id) !== source) throw new CatalogError(`Conflicting catalog source identity ${id}.`);
      if (!origins.has(id)) origins.set(id, { scope, member });
      original.set(id, source);
      members.set(member, Object.freeze({ id, source }));
    }
    scopes.set(`${kind}/${key}`, scope);
    if (kind === 'stdlib') snapshots[key] = Object.freeze(Object.fromEntries(members));
  }

  if (options.themeModules) capture('theme', sharedTheme, options.themeModules);
  for (const [key, value] of Object.entries(record(options.themes ?? {}, 'Themes'))) {
    name(key, 'Theme name');
    if (key === sharedTheme) throw new CatalogError('The theme name __shared__ is reserved for auxiliary source.');
    if (key.includes('/')) throw new CatalogError('Theme names cannot contain slash separators.');
    if (themes.length === catalogLimits.themes) throw new CatalogError('Source catalog exceeds 256 themes.', true);
    const theme = typeof value === 'string' ? { source: value } : record(value, 'Theme');
    const direct = 'id' in theme;
    const modules = direct ? {} : record(theme.modules ?? {}, 'Theme modules');
    capture('theme', key, { ...modules, [`puml-theme-${key}.puml`]: direct ? theme : theme.source });
    themes.push(key);
  }
  for (const [raw, value] of Object.entries(record(options.standardLibraries ?? {}, 'Standard libraries'))) {
    const key = name(raw, 'Standard library name').toLowerCase();
    if (key.includes('/')) throw new CatalogError('Standard library names cannot contain slash separators.');
    if (libraries.size === catalogLimits.libraries) throw new CatalogError('Source catalog exceeds 256 standard libraries.', true);
    if (libraries.has(key)) throw new CatalogError(`Duplicate normalized standard library ${key}.`);
    const library = record(value, 'Standard library');
    const version = library.version ?? '', source = library.source ?? '';
    if (typeof version !== 'string' || typeof source !== 'string' ||
        version.length > catalogLimits.nameCharacters || source.length > catalogLimits.nameCharacters)
      throw new CatalogError('Library version/source metadata must be strings of at most 8000 characters.');
    characters += key.length + version.length + source.length;
    if (characters > catalogLimits.characters) throw new CatalogError('Source catalog exceeds 4000000 characters.', true);
    libraries.set(key, Object.freeze({ name: key, version, source }));
    capture('stdlib', key, library.modules);
  }

  function address(id: string): CatalogAddress | undefined {
    const stable = origins.get(id);
    if (stable) return stable;
    const uri = /^(theme|stdlib):\/\/\/([^/]+)\/(.*)$/.exec(id);
    if (!uri) return;
    const [, kind, namespace, path] = uri;
    let key: string, member: string;
    try {
      key = decodeURIComponent(namespace!);
      member = decodeURIComponent(path!);
    } catch {
      throw new CatalogError('Catalog source identity contains malformed URI escapes.');
    }
    const scope = scopes.get(`${kind}/${kind === 'stdlib' ? key.toLowerCase() : key}`);
    if (scope) return { scope, member };
  }

  function standardLibrary(target: string): CatalogAddress | undefined {
    if (!target.endsWith('>')) throw new CatalogError('Unclosed standard-library reference.');
    const body = target.slice(1, -1), slash = body.indexOf('/');
    if (slash < 1 || slash === body.length - 1) throw new CatalogError('Use <library/member> for a standard-library reference.');
    const scope = scopes.get('stdlib/' + body.slice(0, slash).toLowerCase());
    if (scope) return { scope, member: body.slice(slash + 1) };
  }

  const include: IncludeResolver = ({ target, from }) => {
    const qualified = target.startsWith('<');
    const direct = qualified ? standardLibrary(target) : address(target);
    const owner = !direct && !qualified && from && !/^[a-z][a-z\d+.-]*:/i.test(target) && !posix.isAbsolute(target)
      ? address(from) : undefined;
    if (!direct && !owner) return;
    const { scope } = direct ?? owner!;
    const member = direct?.member ?? target;
    const relative = (file: string) => owner ? posix.join(posix.dirname(owner.member), file) : posix.normalize(file);
    if (outsideCatalog(relative(member))) return;
    const shared = scope.kind === 'theme' && scope.name !== sharedTheme ? scopes.get('theme/' + sharedTheme) : undefined;
    const providers = shared ? [scope, shared] : [scope];
    const candidates = posix.extname(member) ? [member] : [member, `${member}.puml`, `${member}.iuml`];
    // For each spelling, try its sibling and namespace root. This keeps
    // the declared extension order when both forms are supplied.
    for (const file of candidates) for (const provider of providers) {
      const source = provider.members.get(relative(file)) ?? provider.members.get(posix.normalize(file));
      if (source) return { ...source };
    }
  };

  return Object.freeze({
    themeNames: Object.freeze(themes.sort()),
    standardLibraries: sortedLibraries(libraries),
    standardLibraryModules: Object.freeze(snapshots), include,
  });
}

/** Preserve resolver precedence in snapshots as well as live lookups.
 * A library is fully portable only if each provider can list its members. */
export function combineSourceCatalogs(...catalogs: readonly SourceCatalog[]): SourceCatalog {
  if (catalogs.length > catalogLimits.providers) throw new CatalogError('Source catalog exceeds 64 providers.', true);
  const themes = new Set<string>();
  const libraries = new Map<string, StandardLibraryInfo>();
  const snapshots = new Map<string, Map<string, Readonly<IncludeSource>>>();
  const partial = new Set<string>();
  const providers: IncludeResolver[] = [];
  let characters = 0;

  for (const catalog of catalogs) {
    record(catalog, 'Source catalog');
    if (!Array.isArray(catalog.themeNames) || typeof catalog.include !== 'function')
      throw new CatalogError('Source catalog requires themeNames and an include callback.');
    providers.push(catalog.include);
    for (const key of catalog.themeNames) {
      name(key, 'Theme name');
      if (key.includes('/')) throw new CatalogError('Theme names cannot contain slash separators.');
      if (!themes.has(key)) characters += key.length;
      themes.add(key);
    }
    for (const [key, row] of Object.entries(record(catalog.standardLibraries, 'Standard libraries'))) {
      name(key, 'Standard library name');
      const info = record(row, 'Library metadata');
      const { version, source } = info;
      if (key !== key.toLowerCase() || key.includes('/') || info.name !== key ||
          typeof version !== 'string' || typeof source !== 'string' ||
          version.length > catalogLimits.nameCharacters || source.length > catalogLimits.nameCharacters)
        throw new CatalogError('Library metadata requires lowercase names and bounded version/source strings.');
      if (!libraries.has(key)) {
        libraries.set(key, Object.freeze({ name: key, version, source }));
        characters += key.length + version.length + source.length;
      }
      const snapshot = catalog.standardLibraryModules?.[key];
      if (!snapshot) {
        partial.add(key);
        continue;
      }
      const members = snapshots.get(key) ?? new Map<string, Readonly<IncludeSource>>();
      snapshots.set(key, members);
      for (const [raw, value] of Object.entries(record(snapshot, 'Library module snapshot'))) {
        const member = portableMember(raw);
        const { id, source } = record(value, 'Library module');
        if (typeof id !== 'string' || typeof source !== 'string' || source.length > catalogLimits.moduleCharacters)
          throw new CatalogError('Library module snapshots require bounded source strings and IDs.');
        name(id, 'Catalog source ID');
        if (!members.has(member)) members.set(member, Object.freeze({ id, source }));
      }
    }
  }
  if (themes.size > catalogLimits.themes || libraries.size > catalogLimits.libraries || characters > catalogLimits.characters)
    throw new CatalogError('Combined source catalog exceeds 256 themes/libraries or 4000000 metadata characters.', true);
  const complete = Array.from(snapshots, ([key, members]) => [key, Object.freeze(Object.fromEntries(members))] as const)
    .filter(([key]) => !partial.has(key));
  const include: IncludeResolver = request => {
    for (const provider of providers) {
      const found = provider(request);
      if (found) return found;
    }
  };
  return Object.freeze({
    themeNames: Object.freeze([...themes].sort()),
    standardLibraries: sortedLibraries(libraries),
    standardLibraryModules: Object.freeze(Object.fromEntries(complete)), include,
  });
}
