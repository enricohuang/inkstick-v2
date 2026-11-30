import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { createSourceDecoder, type SourceDecoder } from '../source-decoding.js';
import {
  CatalogError, catalogLimits, combineSourceCatalogs, createMemorySourceCatalog,
  type CatalogModule, type SourceCatalog, type StandardLibrarySource, type ThemeSource,
} from './catalog.js';
import type { IncludeSource } from './types.js';

export interface FileSourceCatalogOptions {
  themePaths?: readonly string[];
  standardLibraryPaths?: readonly string[];
  baseDirectory?: string;
  decode?: SourceDecoder;
  metadata?: Readonly<Record<string, { version?: string; source?: string }>>;
}

const sourceExtension = /\.(?:puml|iuml|uml|pu|json|txt|css|skin)$/i;
const themeFilename = /^puml-theme-(.+)\.puml$/;

/** PlantUML Themes, “Local themes”. Snapshot the named theme
 * entry and its neighboring files with their real paths as source IDs.
 * Standard libraries use a directory per namespace under each root.
 * https://plantuml.com/theme
 * https://plantuml.com/stdlib */
export function createFileSourceCatalog(options: FileSourceCatalogOptions = {}): SourceCatalog {
  const {
    baseDirectory = process.cwd(), themePaths = [], standardLibraryPaths = [], metadata,
  } = options;
  if (themePaths.length + standardLibraryPaths.length >= catalogLimits.providers)
    throw new CatalogError('Source installation exceeds 63 search roots.', true);
  const decode = options.decode ?? createSourceDecoder();
  const catalogs: SourceCatalog[] = [];
  const standardLibraries: Record<string, StandardLibrarySource> = Object.create(null);
  let files = 0, characters = 0, scanned = 0;

  function* entries(directory: string) {
    const ordered = readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'));
    for (const entry of ordered) {
      if (++scanned > catalogLimits.scanEntries) throw new CatalogError('Source installation exceeds 10000 directory entries.', true);
      yield entry;
    }
  }

  function snapshot(file: string): IncludeSource {
    const id = realpathSync(file);
    const tooLarge = () => new CatalogError('Catalog source file exceeds 4000000 bytes.', true);
    if (statSync(id).size > catalogLimits.characters) throw tooLarge();
    const data = readFileSync(id);
    if (data.length > catalogLimits.characters) throw tooLarge();
    let source: string;
    try { source = decode(data, id); }
    catch (error) {
      if (options.decode) throw error;
      throw new CatalogError('Catalog source file is not valid UTF-8.');
    }
    characters += id.length + source.length;
    if (++files > catalogLimits.modules || characters > catalogLimits.characters)
      throw new CatalogError('Source installation exceeds 1000 files or 4000000 characters.', true);
    return { id, source };
  }

  function scan(root: string): Record<string, CatalogModule> {
    const modules: Record<string, CatalogModule> = Object.create(null);
    function visit(directory: string, prefix: string, depth: number) {
      if (depth > catalogLimits.depth) throw new CatalogError('Source installation exceeds 40 directory levels.', true);
      for (const entry of entries(directory)) {
        const member = prefix + entry.name;
        const file = join(directory, entry.name);
        if (entry.isDirectory()) visit(file, member + '/', depth + 1);
        else if (entry.isFile() && (sourceExtension.test(entry.name) || !posix.extname(entry.name))) modules[member] = snapshot(file);
      }
    }
    visit(root, '', 0);
    return modules;
  }

  for (const location of themePaths) {
    const modules = scan(resolve(baseDirectory, location));
    const themes: Record<string, ThemeSource> = Object.create(null);
    for (const [member, source] of Object.entries(modules)) {
      const matched = themeFilename.exec(member);
      if (matched && !member.includes('/')) themes[matched[1]!] = { source };
    }
    catalogs.push(createMemorySourceCatalog({ themes, themeModules: modules }));
  }
  for (const location of standardLibraryPaths) {
    const directory = resolve(baseDirectory, location);
    for (const entry of entries(directory)) {
      if (!entry.isDirectory()) continue;
      const key = entry.name.toLowerCase();
      if (Object.hasOwn(standardLibraries, key)) continue;
      standardLibraries[key] = { modules: scan(join(directory, entry.name)), ...metadata?.[key] };
    }
  }
  catalogs.push(createMemorySourceCatalog({ standardLibraries }));
  return combineSourceCatalogs(...catalogs);
}
