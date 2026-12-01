const guide = 'docs/source-names.md';

/** UML 2.5.1, §7.4 (Namespaces) distinguishes ownership and name
 * resolution. PlantUML Class “Namespaces” and “Automatic package
 * creation” supply the source syntax for building name paths.
 * https://www.omg.org/spec/UML/2.5.1
 * https://plantuml.com/class-diagram */
export const namespaceCapabilities = {
  structuralNames: {
    field: 'qualifiedName',
    semantics: 'Name segments are distinct from canonical IDs and drawn captions. The active separator splits source paths.',
    declarations: 'Classifier names admit Unicode and selected punctuation. Map, State and Description declarations have their own name readers.',
    references: 'Use an alias or quote a punctuation-bearing name where a bare endpoint is ambiguous beside a relationship marker.',
    targets: 'Quote a literal name beginning with $ when a view or member control would otherwise read a tag.',
    literalDisplay: 'An unclosed inline link opening in a caption remains literal. Dedicated link commands require a complete link.',
    reference: `${guide}#identities-and-aliases`,
    classifierReference: 'docs/source-leading-dash-names.md',
  },
  structuralDeclarationAliases: {
    source: 'Write Code as "Display" or "Display" as Code. Description also admits a pair of bare words.',
    identity: 'A qualified alias supplies the path used by later relationships and lookups. The displayed text can be shared by different aliases.',
    canonical: 'id, qualifiedName, label and body in JSON v1.',
    reference: `${guide}#identities-and-aliases`,
  },
  quotedNames: {
    source: 'Quoted source names keep raw backslashes for identity. The separate display reader decodes caption escapes.',
    binding: 'Bare and quoted references can select the same name when both forms are admitted by the family reader.',
    boundaries: 'An escaped quote in a rich caption follows the caption reader. JSON and JavaScript use their own string-literal rules.',
    reference: `${guide}#identities-and-aliases`,
  },
  absoluteNames: {
    source: ['set separator ::', 'Request -- ::Catalog::Item', '::Catalog::Item -- Worker',
      'note right of ::Catalog::Item: Root owner', 'note right of "::Catalog::Item"'],
    semantics: 'A rooted Class reference selects a name from the diagram root using the separator active at that row. Aliases and forward declarations use the same qualified paths.',
    gaps: ['UML namespace imports and repository-wide name resolution'],
    reference: `${guide}#rooted-and-relative-paths`,
  },
  namespaceSeparators: {
    commands: ['set separator VALUE', 'set namespaceSeparator VALUE'],
    default: '.',
    disabled: 'none',
    source: 'Set an admitted punctuation or Unicode separator, ::, or none. Two trailing backslashes spell a backslash separator.',
    fields: ['qualifiedName', 'namespaceLayout', 'namespaceDisplaySeparator'],
    semantics: 'The active separator controls each source path. The final enabled separator controls joined captions in the compact namespace view.',
    gaps: ['UML imports and type resolution across repositories'],
    reference: `${guide}#separators-and-compact-labels`,
  },
  packageNames: {
    source: 'Use a braced package or namespace to open a scope. A namespace with a quoted display takes an alias.',
    semantics: 'The active separator splits qualified names. Inactive punctuation can be part of a literal declaration name.',
    boundaries: 'Namespace declarations require a body. A compact Package view can also refer to existing packages with a brace-free spelling.',
    reference: `${guide}#package-and-note-ownership`,
  },
  containmentScopes: {
    canonical: 'container: true records an empty scope. Owned nodes refer to the scope ID in parent.',
    source: 'A multiline structural or State brace pair preserves scope intent when the body is empty or contains only annotations.',
    interchange: 'Empty ordinary State scopes retain their scope shape in the edition-specific diagram interchange. Statechart export requires an ordinary child State.',
    reference: `${guide}#package-and-note-ownership`,
  },
  graphNoteOwners: {
    wrappers: ['(Alias)', ':Alias:', '[Alias]'],
    source: 'Point a note at the written identity or alias in the selected family. A caption can use a separate display name.',
    namespaces: 'Inline notes can address a whole qualified name. Quote a doubled-colon path in a multiline note to keep it together.',
    canonical: 'Notes carry attachment.of and may select attachment.member for a classifier row.',
    reference: `${guide}#package-and-note-ownership`,
  },
} as const;
