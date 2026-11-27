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
