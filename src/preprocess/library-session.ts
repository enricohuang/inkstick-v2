import { ArchiveError } from '../archive.js';
import type { ImageRequest } from '../image-resources.js';
import type { LibraryImage, SourceLibrary } from './archive-library.js';
import { maxLibraries, maxLibraryBytes } from './library-resolvers.js';
import type { IncludeRequest, IncludeSource } from './types.js';

/** Search state belongs to a source execution. Resolver snapshots can be reused. */
export class LibrarySession {
  private readonly libraries = new Map<string, SourceLibrary>();
  private readonly owners = new Map<string, SourceLibrary>();
  private bytes = 0;

  get hasLibraries(): boolean {
    return this.libraries.size > 0;
  }

  owns(source: string): boolean {
    return this.owners.has(source);
  }

  add(library: SourceLibrary): void {
    const { id, bytes } = library;
    if (this.libraries.has(id)) return;
    if (this.libraries.size === maxLibraries)
      throw new ArchiveError(`Imported libraries exceed ${maxLibraries} archives.`, true);
    const total = this.bytes + (bytes ?? 0);
    if (total > maxLibraryBytes)
      throw new ArchiveError(`Imported archive bytes exceed ${maxLibraryBytes}.`, true);
    this.bytes = total;
    this.libraries.set(id, library);
  }

  private read(library: SourceLibrary, request: IncludeRequest): IncludeSource | undefined {
    const source = library.include(request);
    if (source && typeof source.id === 'string') this.owners.set(source.id, library);
    return source;
  }

  ownedMember(request: IncludeRequest): IncludeSource | undefined {
    const owner = request.from && this.owners.get(request.from);
    return owner ? this.read(owner, request) : undefined;
  }

  importedMember(request: IncludeRequest): IncludeSource | undefined {
    for (const library of this.libraries.values()) {
      const source = this.read(library, request);
      if (source) return source;
    }
    return undefined;
  }

  /** The containing archive resolves its paths before external loaders.
   * The import search model follows PlantUML Preprocessing, “Building
   * custom library [!import, !include]”. https://plantuml.com/preprocessing */
  ownedImage(request: ImageRequest): LibraryImage | undefined {
    const owner = request.from ? this.owners.get(request.from) : undefined;
    return owner?.image?.(request);
  }

  importedImage(request: ImageRequest): LibraryImage | undefined {
    const owner = request.from ? this.owners.get(request.from) : undefined;
    for (const library of this.libraries.values()) {
      if (library === owner) continue;
      const image = library.image?.(request);
      if (image) return image;
    }
  }
}
