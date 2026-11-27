# UML metamodel reflection

Use `getUmlMetamodelCatalog(version)` to query the pinned source facts for
UML 2.3, 2.4, 2.5, or 2.5.1. The release determines the exact artifact and
source encoding. Diagram authoring profiles are configured independently.

```sh
node examples/semantic/metamodel.mjs
```

The example reads the UML 2.5.1 definition of `Class::ownedAttribute`, including
its type, multiplicity, composite ownership, and opposite. Query definitions
by their source IDs. Each definition retains its artifact occurrence and
source path. Use `definitions(id)` for repeated IDs and `definition(id)` when
an ID identifies a single record.

The catalog returns immutable metadata. The capability flags describe this
reflection surface. The machine-readable sources and their digests travel
inside the [bundled snapshots](../schema/semantic). [Third-party
notices](../THIRD_PARTY_NOTICES.md) identify the governing standards.

## UML Diagram Interchange catalog

Use `getUmlDiagramInterchangeCatalog()` to reflect on UML 2.5.1 UMLDI and the
DD 1.1 DI and DC models it specializes. The catalog keeps the document URI
and fragment together, so equal fragment IDs in dated UML releases retain
separate meanings. It reports inheritance, redefined roles, nested value
types and constraint metadata.
[OMG UML 2.5.1 §§B.1 and B.2](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/diagram-metamodel.mjs
```

The example traces `UMLShape.bounds` to the DI declaration and DC datatype,
then looks up the UMLDI redefinition of an edge endpoint. Pass `maxSteps` in
the options object for bounded traversal. The source URLs, reference
bindings, and SHA-256 digests are in the bundled
[UMLDI catalog](../schema/semantic/umldi-2.5.1.catalog.json).

## Canonical UMLDI records

The `inkstick.uml-diagrams` version 1 carrier binds an embedded UML 2.5.1
model to one or more diagram resources. Elements use metaclass identities
from the source catalog. Property keys include the declaring document URI
and fragment. Elements in the model and diagram stores share one ID space
within each resource URI.

```sh
node examples/semantic/diagram-bounds.mjs
node examples/semantic/diagram-bounds.mjs --json
```

The [example](../examples/semantic/diagram-bounds.mjs) records a Class
shape linked to its model element and encodes its rectangle as a DC
`Bounds` value. Helpers resolve unambiguous short property names. When
several inherited declarations share a name, pass the exact key from
`diagramPropertyKey()`. `parseUmlDiagramJson()` checks the transport
shape, edition and resource identities.

### Validate inline geometry

Use `inspectUmlDiagramDataValue()` to check a DC `Point`, `Bounds`,
`Dimension` or `Color`. Bounds accept signed coordinates and require
non-negative width and height. Colors require three integer channels in
the inclusive range 0–255. Equal real values compare exactly across
decimal spellings. [OMG DD 1.1 DC source](https://www.omg.org/spec/DD/20131001/DC.xmi)

```sh
node examples/semantic/diagram-geometry-values.mjs
```

The inspector returns qualified field paths for value errors and an
`inconclusive` status if its work or depth budget is exhausted.

### Inspect diagram topology and style

`inspectUmlDiagramDocument()` resolves model and diagram references by full
resource identity. A projected view preserves the stored stacking order,
model bindings, bounds and waypoints. A missing ordered child list can
yield an inconclusive report even when inverse references establish its
membership. [OMG UML 2.5.1 §B.2.2](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/diagram-library-topology.mjs
```

Effective style resolves per property from local style, shared style and the
owning element chain. `UmlDiagramIndex.effectiveStyle()` gives each resolved
value with its source style and element. [OMG DD 1.1 §9.3.5](https://www.omg.org/spec/DD/1.1/PDF/)

Set `checkRules: true` to run the selected source-bound UMLDI predicates
alongside storage and reference checks. Unavailable predicates appear in
the report. Use `UmlDiagramRepository` for atomic replacement with a revision
check. A failed replacement leaves the current snapshot available.

### Inspect XML name bindings

`UmlDiagramXmiBindingIndex` resolves classifier names by namespace URI and
local name. It reports the exact schema types, structured values and
derived properties defined by the default XMI mapping. A short XML name
can select two distinct native declarations. The report retains both
identities so a configured profile can resolve the collision explicitly.
[OMG XMI 2.5 PTC §§7.8 and 7.11](https://www.omg.org/spec/XMI/2.5/Beta1/PDF)

```sh
node examples/semantic/diagram-xmi-names.mjs
```

### Exchange standalone DC values as XML

Use `exportUmlDiagramDataXmi()` and `importUmlDiagramDataXmi()` with
`umlDiagramXmiProfile` to exchange a typed geometry value. The XML carries
the DC type and its fields. DC values have no object identity. The strict
writer reports a loss if a real value cannot be represented as binary64.
[OMG XMI 2.5 PTC §§7.8.4 and 7.8.7](https://www.omg.org/spec/XMI/2.5/Beta1/PDF)

```sh
node examples/semantic/diagram-dc-xmi.mjs --xml
```

### Exchange a model and its diagrams together

Use `exportUmlDiagramXmi()` with `umlDiagramXmiProfile` to produce a catalog
of addressed XML documents. The catalog can contain separate model and
diagram documents or co-locate them. Each referenced document must be
supplied on import. The configured profile uses `diagramName` for the DI
diagram name and `name` for the inherited UML name.
[OMG XMI 2.5 PTC §§7.6, 7.8 and 7.11](https://www.omg.org/spec/XMI/2.5/Beta1/PDF)

```sh
node examples/semantic/diagram-library-xmi.mjs
node examples/semantic/diagram-library-xmi.mjs --bundle
```

Import the complete bundle to retain exact canonical IDs, explicit
defaults and empty collections. Import its `profile` and `resources` alone
to reconstruct the graph from primary XML. Preservation attaches to the
original XML bytes. Select `lossMode: 'allow'` when binary64 approximation
is acceptable and keep the preservation data for the exact values.

#### Include native Profile applications

Use `diagramProfiles: true` on both export and import when the model carries
native Profile applications. Add `expandedProfiles: true` when opening
primary XML for a version 2 carrier. Each stereotype instance carries its
selected native base Property. Diagram model bindings still refer to the
base UML elements. [OMG UML 2.5.1 §§B.2.6 and 12.4.9](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/diagram-audit-xmi.mjs
```

A Profile-aware import also restores native model field names for SDK
inspection and editing. Use `maxProfileSteps` to bound the Profile analysis
and interchange work.

#### Generate offline XMI schemas

`generateUmlDiagramXmiSchemas()` produces eight XSD files with local imports
and content hashes. Put all eight files in one directory and select
`schema-xmi.xsd` as the root. The wrapper checks top-level declarations.
Nested `xmi:Any` content and UMLDI references still need the typed importer.
[OMG XMI 2.5 PTC §8.2](https://www.omg.org/spec/XMI/2.5/Beta1/PDF)

```sh
node examples/semantic/diagram-xmi-schemas.mjs local-schemas
```

#### Export and import complete artifact directories

`prepareSemanticXmiExportArtifacts()` and
`prepareSemanticXmiImportArtifacts()` return the full artifact set with its
manifest. Set `includeSchemas: true` for the eight offline XSD files.

The CLI accepts the same explicit profile, with `--xmi-schemas` for the
schema set. Use a new output directory so the CLI can publish the complete
set together.

```sh
profile=uml-2.5.1-umldi-dd-1.1-xmi-2.5-ptc-2014-09-21-diagram-name-tag
node examples/semantic/diagram-library-xmi.mjs --document |
  inkstick semantic-xmi-export - --profile "$profile" --xmi-schemas --output-dir library-export
inkstick semantic-xmi-import library-export/bundle.json --output-dir library-import
```

Add `--diagram-profiles` to both commands to use the Profile-aware codec.
On primary import of an expanded carrier, also pass `--expanded-profiles`.

The local `inkstick-mcp` server exposes
`inkstick_semantic_xmi_export` and `inkstick_semantic_xmi_import`.
Tool results include the manifest plus embedded XML, JSON and optional XSD
resources. Set `includeSchemas: true` and `diagramProfiles: true` on the
appropriate requests to use those modes over stdio.

### Reflect the unmerged UML 2.2 sources

Use `getUml22SourceCatalog()` for the dated UML 2.2 Infrastructure,
Superstructure and five level documents. The catalog retains each
logical document URI, the OMG delivery URL, source hash, declaration
ID and source path. A qualified reference has a `source` document URI
and `ref` within that document. The Infrastructure and Superstructure
delivery filenames differ from their logical identities, so use
`documentUri` as the reference source.

```sh
node examples/semantic/uml22-source-catalog.mjs
```

The example reads the Infrastructure Class declaration and its owned
attribute bounds using CMOF metadata. See UML 2.2 Infrastructure
(formal/09-02-04), Superstructure (formal/09-02-02), and machine-readable
artifacts ptc/08-05-06 through ptc/08-05-12.
[OMG UML 2.2](https://www.omg.org/spec/UML/2.2/)

### Assemble a UML 2.2 source level

`assembleUml22Metamodel` accepts `L0`, `L1`, `L2`, `L3` or `LM`.
The result retains the qualified source origins, contextual references and
type selection evidence. Where a published table supplies a type omitted
from the source XMI, its clause, URL and digest accompany that evidence.
The result is a partial structural assembly with the remaining source
rules listed in `pendingRequired`.

```sh
node examples/semantic/uml22-source-assembly.mjs L1
```

The assembly follows the source edition's PackageMerge semantics.
[OMG UML 2.2 Infrastructure §11.9.3](https://www.omg.org/spec/UML/2.2/Infrastructure/PDF)

### Inspect source records and selected assembly checks

A versioned `inkstick.uml-source-query` selects a source declaration,
qualified Property, level, dependency list, assembly or assembly-check
report. Select the `uml-2.2-ptc-2008-05-unmerged-source` profile and
use the query's explicit kind. Assembly-check reports retain selected
source and result redefinitions, passive constraint source hashes
and pending obligations.

```sh
node dist/cli.js semantic-inspect examples/semantic/uml22-class.source.json --json
```

Send the same document as `model` to `inkstick_semantic_inspect`, or
call `inspectUmlMetamodelSource` in the SDK. For the unified inspection
entry points, `maxClassifierSteps` limits the selected source query.
