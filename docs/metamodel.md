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
[OMG UML 2.5.1 Annex B.3](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/diagram-metamodel.mjs
```

The example traces `UMLShape.bounds` to the DI declaration and DC datatype,
then looks up the UMLDI redefinition of an edge endpoint. Pass `maxSteps` in
the options object for bounded traversal. The source URLs, reference
bindings, and SHA-256 digests are in the bundled
[UMLDI catalog](../schema/semantic/umldi-2.5.1.catalog.json).
