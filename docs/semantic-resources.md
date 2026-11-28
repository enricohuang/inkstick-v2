# Canonical model resources

The native resource transport uses a separate header from diagram JSON.

```json
{
  "format": "inkstick.uml-model",
  "version": 1,
  "umlVersion": "2.5.1",
  "resources": []
}
```

A resource has an absolute URI and a list of elements. An element has a
resource-local `id`, an exact `metaclass` name and a map of property names to
atom arrays. Repeated local IDs in distinct resources refer to distinct elements.

Atoms include strings, booleans, `{ "integer": "9007199254740993" }`,
`{ "real": "0.100000000000000000001" }`, `{ "unlimited": "*" }`, and
`{ "ref": "account" }` with an optional `resource` URI. Numeric atoms preserve
precision. Empty arrays, absent properties and empty strings carry distinct
values. Input parsing and serialization operate on passive data.

Run the [Billing example](../examples/semantic/billing.model.json) to parse a
resource and resolve a local reference through the SDK.

```sh
node examples/semantic/billing.mjs
```

`SemanticReferenceIndex` resolves against the resources supplied by the
caller. Its reported paths are [JSON Pointers](https://www.rfc-editor.org/rfc/rfc6901).
Expect distinct diagnostics for a missing resource, an absent target ID and
a reference with no resource context. The methods cover transport shape,
address uniqueness and reference resolution. `umlVersion` records the
declared language edition for native interpretation.

## Record transactions

A `SemanticResourceRepository` retains an immutable snapshot and revision.
Use `beginTransaction()` to stage a change and `commit()` to publish it.
The repository checks concrete metaclasses and the configured reference
policy before publication. If validation fails or another edit has advanced
the revision, the live snapshot stays at its current revision. Rename
preserves the resource URI and element ID, so existing references still
resolve. These are record edits. Native ownership and rule checks are
separate capabilities.

```sh
node examples/semantic/billing-edit.mjs
```

## Native ownership

For UML 2.5 and 2.5.1, `NativeOwnershipIndex` resolves concrete composite and
inverse roles from the pinned metamodel. Query the owner, direct children or
transitive descendants by resource URI and ID. A derived `ownedElement` or
`owner` value must agree with the concrete ownership links.

```sh
node examples/semantic/billing-ownership.mjs
```

The facet uses the ownership rules in [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF),
§§6.4.1 and 7.2.3.1, and the Element constraints in its [normative XMI](https://www.omg.org/spec/UML/20161101/UML.xmi).
Its report describes ownership queries. Other native property and behavioral
validation has its own capability boundary.

## Stored property checks

`NativeStoredPropertyIndex` checks primitive values, enumeration literals,
reference target types, cardinality and uniqueness against the pinned UML
2.5 or 2.5.1 property descriptors. Exact real equality compares coefficients
and exponents. Reference equality uses the resolved resource URI and element
ID. A declared default permits omission while the stored data remains unchanged.

```sh
node examples/semantic/billing-validate.mjs
```

The report covers stored properties. Derived values and whole-model constraints
have separate checks and capability flags.

## Native reference sets

`NativeReferenceRelations` resolves reference membership from explicit values
and applicable UML opposites, subsets, and redefinitions. Use
`directedEndpoints()` to read the native source and target sets of a
DirectedRelationship. Use `associationEndSet()` with a source property ID to
disambiguate inverse role names.

```sh
node examples/semantic/billing-relations.mjs
```

Results preserve resource URI and element ID. The index returns membership
sets. It reports incomplete derivation and work-limit failures explicitly.

## Native multiplicity

`NativeMultiplicityIndex` computes literal and absent bounds for UML 2.5
and 2.5.1. Its interval contains exact decimal strings or `*` for an unlimited
upper bound. A missing bound expression normally supplies `1`. An ExtensionEnd
supplies `0` for a missing lower expression. A referenced literal with an absent
scalar uses its own default of `0`. The ordering and uniqueness flags select
`Set`, `OrderedSet`, `Bag` or `Sequence`.

```sh
node examples/semantic/order-lines.mjs
```

The [order lines example](../examples/semantic/order-lines.mjs) queries a `1..*`
property and checks whether it accepts zero entries. `inspect()` distinguishes
computed, invalid and inconclusive intervals. `lowerBound()` and `upperBound()`
evaluate their respective expression independently. An opaque expression body
remains data and produces an inconclusive bound. See the MultiplicityElement
and ExtensionEnd definitions in [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF),
§§7.5.3.2, 7.8.8 and 12.4.2, and the [normative XMI](https://www.omg.org/spec/UML/20161101/UML.xmi).

## Classifier features and interfaces

`NativeClassifierIndex` uses exact Classifier identities and Generalizations
for UML 2.5 and 2.5.1. `allFeatures()` combines owned features with eligible
inherited features and applies explicit redefinitions. `allSlottableFeatures()`
uses the separate slot query and can include private ancestor properties.
`conformsTo()` follows the model's Generalizations. `maySpecializeType()`
evaluates the native metaclass kinds. `isSubstitutableFor()` reads explicit
Substitution contracts.

```sh
node examples/semantic/sorter-classifier.mjs
```

The [sorter example](../examples/semantic/sorter-classifier.model.json) shows
a replacement operation, a private ancestor property that still supports a
slot, and a realized interface inherited from the base sorter. The directly
used interface query follows the incoming Usage and selects its Interface
clients, as specified by the Classifier operation body in [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF),
§9.9.4. The queries return frozen sets of resource-qualified identities.

## Association end validation

`NativeAssociationIndex` checks typed ends, ownership of n-ary ends, binary
aggregation and direct Association specialization for UML 2.5 and 2.5.1.
Supply ordered `memberEnd` arrays for both the general and specific
Association so each specialized end can be compared with the corresponding
parent end. `endTypes()` returns the derived set of Type identities.

```sh
node examples/semantic/route-associations.mjs
```

The [parcel routes example](../examples/semantic/route-associations.model.json)
specializes an Association end from `Parcel` to `TrackedParcel` by using an
explicit Classifier Generalization. See [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF),
§§11.5.3.1 and 11.8.1, for the native Association constraints.

## Standard primitive domains

Use `nativePrimitiveTypesLibrary(umlVersion)` to add the selected OMG standard
library resource to a UML 2.5 or 2.5.1 document. Reference its types through
`library.types`. `NativePrimitiveTypeIndex.lookup()` classifies a type by its
release, resource URI, element ID and membership in the PrimitiveTypes package.

Run [standard-primitives.mjs](../examples/semantic/standard-primitives.mjs) for
an `UnlimitedNatural` lookup. The library cites the OMG UML 2.5.1
[specification](https://www.omg.org/spec/UML/2.5.1), Chapter 21 and Annex E.3.

## Native value queries

`NativeValueSpecificationIndex` evaluates supported literal queries in native UML
2.5 and 2.5.1. It returns exact numeric strings and uses the default supplied by
the selected declaration. Batch requests name an element reference and a query.
`StringExpression.stringValue()` joins its ordered String components. A query
batch has a shared work limit, and String results have a length limit.

Run [shipping-label.mjs](../examples/semantic/shipping-label.mjs) to combine two
String literals and read an Integer beyond JavaScript's safe integer range.
See OMG UML 2.5.1 §§8.2.3, 8.6.17 and 8.6.22.

## Instance slots

`NativeInstanceIndex` checks each Slot against the slottable features of its
InstanceSpecification's classifiers. The defining feature uses a qualified
identity. An InstanceValue supplies the identity of the represented instance.
The index checks its declared classifiers against the feature type and counts
known values against the native multiplicity.

Run [shelf-instances.mjs](../examples/semantic/shelf-instances.mjs) to check a
shelf whose book slot contains a manual. See OMG UML 2.5.1 §9.8.3.

A primitive Slot report preserves exact literal denotations, including the
absence of a value for LiteralNull. It checks the defining feature's primitive
Type against the selected OMG library and evaluates known cardinality, order,
and exact equality. See the ordered, nonunique
[checklist example](../examples/semantic/checklist-slots.mjs).

## Native Port interfaces

Use `NativePortIndex` to query the basic and effective provided and required
Interface sets. The basic sets come from the Port's Type. Conjugation swaps
the effective sets. `inspect()` checks native Port invariants and any explicit
assertions of derived Interfaces. See OMG UML 2.5.1 §§11.8.14.6–11.8.14.7.

Run [dispatch-ports.mjs](../examples/semantic/dispatch-ports.mjs) to compare
a Service Port and its conjugated counterpart.

## Native Behavior methods

Use `NativeBehaviorIndex` to locate a Behavior's context and query ordered
input and output parameters. The method report checks parameter count and
whether a context owns exactly one method for the specification.

Run [parcel-method.mjs](../examples/semantic/parcel-method.mjs) to inspect a
parcel sorter's routing Behavior. See OMG UML 2.5.1 §§13.2.3 and 13.4.2.

## Native Operation signatures

`NativeOperationIndex` queries declared parameters in order, preserving the
input and output projections for `inout`. The return Parameter supplies the
Operation's Type, multiplicity, and ordering and uniqueness flags. `inspect()`
checks concrete Parameter flags and method predicates. Its `capabilities`
reports the available rule set.

Run [route-signature.mjs](../examples/semantic/route-signature.mjs) to read a
method's Operation signature. See OMG UML 2.5.1 §§9.9.11 and 9.9.13.

## Native UseCase Include relationships

`NativeUseCaseIndex.allIncludedUseCases()` visits direct and transitive Includes
in the loaded model. It returns each qualified UseCase identity once. The query
preserves a path back to the source so the native self-inclusion constraint can
identify it. Run [returns-includes.mjs](../examples/semantic/returns-includes.mjs).
See OMG UML 2.5.1 §§18.2.5.5–18.2.5.6.

## Passive OCL expressions

`parseNativeOclExpression()` reads `inkstick.ocl-expression` version 1 and
returns an immutable expression tree. Its edition is `2.3.1`. Use a plain
record or JSON text. The transport bounds tree size, depth and literal length.

Run [sorter-active-expression.mjs](../examples/semantic/sorter-active-expression.mjs)
to inspect an `if` expression with native property navigation. The JSON node
shapes represent selected expressions from OMG OCL 2.3.1 §9.4.

`NativeOclIndex.evaluate()` pairs an expression with a loaded UML model and a
qualified context identity. It evaluates a bounded set of OCL operations,
including native property navigation, typed projections, Boolean operations,
and collection iterators. An evaluated `invalid` value, rejected input, and
an inconclusive capability or budget report have separate representations.
See OMG OCL 2.3.1 §§11.3.1 and 11.5.4–11.9.

Run [sorter-active-evaluation.mjs](../examples/semantic/sorter-active-evaluation.mjs)
to evaluate the conditional against the modeled Sorter class.

`inspectClassBehaviors()` runs the native Class and BehavioredClassifier
constraints. `inspectRules()` also checks selected names, Include, Extend,
Association and GeneralizationSet rules. The native Operation report includes
these diagnostics. Run [check-class-behavior.mjs](../examples/semantic/check-class-behavior.mjs)
to see why an operation's method fails as classifier behavior.

## Native Property subsetting

`NativePropertySubsettingIndex` checks each declared subsetting against its
context, Type, upper bound, and name. `subsettingContext()` returns the owning
classifier or the Types of the other Association ends. `inspectReferences()`
accepts explicit Property identities for a focused report.

Run [collection-subsets.mjs](../examples/semantic/collection-subsets.mjs) to
check a specialized archive's manuscripts. See OMG UML 2.5.1 §§9.9.17.7–9.9.17.8.

`NativePropertyIndex` adds composition, opposite-end typing, qualifiers and
derived union flag checks to the Property report. It includes subsetting when
those relationships occur. Run [inventory-ends.mjs](../examples/semantic/inventory-ends.mjs)
for a composite qualified end with an unbounded item collection. Each item's
opposite end can refer to at most one shelf. See OMG UML 2.5.1 §9.9.17.8.

## Native call signatures

`NativeCallActionIndex` checks static CallOperation, CallBehavior and
StartObjectBehavior actions. The signature resolves the called element,
ordered argument and result Pins, and their Parameter counterparts. The
report includes Pin flags, Type direction, multiplicity and target membership.

Run [register-parcel.mjs](../examples/semantic/register-parcel.mjs) to inspect
a native operation call. See OMG UML 2.5.1 §§16.14.8–16.14.10 and 16.14.53.

## Native template binding

`NativeTemplateIndex` reports signature membership, declared template status,
substitutions and effective actuals. An explicit substitution selects the
actual. When omitted, the formal's compatible default supplies the actual.
`binding()` reports which of these paths selected each actual.

Run [batch-size-template.mjs](../examples/semantic/batch-size-template.mjs)
for an Integer value formal whose explicitly typed default is `64`. See OMG
UML 2.5.1 §§7.3.3.3 and 8.6.22.5.

### Transfer a template binding

Use `NativeTemplateIndex.transfer(binding)` to inspect an isolated copy of the
source template with actuals substituted in its owned elements. The transfer
relates each copy to its original identity and records which bound formals
were removed. Equivalent generalizations and template Operation methods have
their own copied roots. The authored model retains its original binding.
[OMG UML 2.5.1 §7.3.3.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/catalogue-template-transfer.mjs
node examples/semantic/catalogue-template-transfer.mjs --json
```

### Inspect the effective contents of a bound Classifier

`classifierComposition()` evaluates one anonymous general per binding
alongside the bound Classifier's declared members and Generalizations. Pass
its `evaluationModel` to `NativeClassifierIndex` to inspect the effective
Features. `inspectEffectiveTransfers()` reports failures against the bound
source element and includes copy identities when the failure involves a
transferred member. These checks are also part of native repository admission.
[OMG UML 2.5.1 §§7.3.3.4 and 9.3.3.1](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/catalogue-template-composition.mjs
```

## Native Profile declarations

Use `getNativeProfileCapabilities()` or `inkstick semantic-capabilities --json`
to inspect Profile carriers, workflow options and source pins.
The stdio tool `inkstick_notations` exposes the same report under
`nativeSemantics.profiles`.

`createNativeUmlProfile()` creates flat Profile declarations with Class or
Property Extensions, primitive or enumeration tags, and literal defaults.
Load `nativeProfileLibraries().resources` alongside its output to resolve the
dated metamodel and primitive references. `nativeExpandedProfileLibraries()`
provides metaclass identities for the expanded target list.

Run [audit-profile-definition.mjs](../examples/semantic/audit-profile-definition.mjs)
to build an audit stereotype and resolve its base role. See OMG UML 2.5.1
§§12.3.3.6–12.3.3.7 and 12.4.7.4.

## Native redefinition

`NativeRedefinitionIndex` checks declared redefinitions using their source
metaclass operation, redefinition context, and leaf flag. It includes selected
Property, Operation, Activity and StateMachine rules. `inspectReferences()`
accepts explicit redefining identities for a focused report.

Run [reading-room-redefinition.mjs](../examples/semantic/reading-room-redefinition.mjs)
to check a Property whose type specializes the original type. See OMG UML
2.5.1 §§9.9.17.7 and 9.9.18.7–9.9.18.8.

`NativeProfileIndex` validates the declared Profile, pinned imports and flat
Extension roles. `profile()` returns the canonical definition identity and
hash. Resolve a stereotype in that Profile with `stereotypeInScope()`.
[inspect-audit-profile.mjs](../examples/semantic/inspect-audit-profile.mjs)
shows both queries.

Pass `{ expandedProfiles: true }` to inspect qualified Profile imports and
nested definitions. A stereotype definition exposes its abstractness,
effective tags, and candidate Extension roles with their declaring identity.
[expanded-audit-profile.mjs](../examples/semantic/expanded-audit-profile.mjs)
shows a concrete stereotype inheriting Class and StateMachine roles. Each
role has multiplicity `0..1`. See OMG UML 2.5.1 §§12.3.3.6 and 12.4.9.6.

`NativeProfileTagIndex` reports the exact tag domain, explicit collection and
effective values. A missing collection can use a literal default. An explicit
empty collection is checked against the tag multiplicity. Expanded instances
can use inherited Properties and qualified reference tags.
[Audit tag values](../examples/semantic/audit-tag-values.mjs) reads an inherited
Integer default from an expanded carrier.

Apply a Profile to a native Package with `applyNativeUmlProfile()`. Use
`applyNativeUmlStereotype()` to create a concrete instance and, when several
roles are compatible, pass one base Property in `baseProperties`. Each
expanded instance stores exactly one active role. `NativeProfileApplicationIndex`
checks the Package scope, definition hash, base role and tag values. Pass
`{ completeApplications: true }` to check required roles before publication.

Run [apply-audit-profile.mjs](../examples/semantic/apply-audit-profile.mjs) to
select the StateMachine role for an Audit stereotype instance. See OMG UML
2.5.1 §§12.3.3.3, 12.3.3.6 and 12.4.9.6.

`NativeOwnershipRepository.beginTransaction()` stages compound native changes.
A commit checks the candidate with the native indexes and publishes one new
snapshot on success. Profile edits can set tags, add instances, unapply a
Profile, or remove a native base with its owned descendants. Add
`completeProfileApplications: true` when a commit must satisfy all required
roles. [Audit transaction](../examples/semantic/audit-native-transaction.mjs)
combines two Profile edits in one revision.

Use [`inkstick.profile-edit` version 1](../schema/profile-edit-v1.json) with
`editNativeProfiles()` for a passive, atomic edit request. The result carries
the updated canonical model. The CLI reads the same request from a file or
stdin. Errors report the rejected edit or native data path.

```sh
node examples/semantic/audit-profile-edits.mjs --request | inkstick semantic-profile-edit - --json
```

## Native XMI interchange

Inspect the installed adapter, identity controls and UMLDI Profile carrier
before choosing an interchange operation.

```sh
inkstick semantic-capabilities --eclipse-uml2-adapter --json
inkstick semantic-capabilities --xmi-identity-capabilities --json
inkstick semantic-capabilities --diagram-profile-capabilities --json
```

The SDK maps canonical UML 2.5 and 2.5.1 resources to their respective native
XMI profiles. Choose the edition explicitly with `native25XmiProfile` or
`nativeXmiProfile`. This mapping follows the published PTC source identified
as ptc/2014-09-21 in the OMG catalog. [OMG XMI 2.5 PTC mapping, Chapter 7](https://www.omg.org/spec/XMI/2.5/Beta1/PDF)

```sh
node examples/semantic/xmi-collection.mjs
node examples/semantic/xmi-collection.mjs --bundle
```

The [collection fixture](../examples/semantic/xmi-collection.model.json)
encodes each resource as XML. Its owned Property uses a relative `href` to
the Class in a second document. Pass only `profile` and `resources` into
`importNativeXmi` to read primary XML. Pass the whole bundle to restore
canonical IDs, element order and suppressed source properties from the
preservation manifest. The manifest is tied to the exact input XML.

To admit binary64 rounding during export, set `lossMode: 'allow'`. If a
passive `xmi:Extension` accompanies an edited model, select an explicit
`extensionDecision` to preserve or drop it. To import UUID definitions or
anonymous contained definitions under the UML 2.5.1 profile, select
`identities: { version: 1, reconcileUuids: true }` and add
`anonymousContained: true` for the latter. Links resolve within the supplied
documents. The importer returns their source locations.

### Stereotype applications in primary XML

Under the UML 2.5.1 mapping, each application is a classifier instance in
the Profile namespace. The XML field for the selected role can be
`base_StateMachine` or `base_Class`, for example. Its `xmi:idref` or `href`
points to the base element. The field name identifies the active role even
when the target conforms to both candidates. [OMG UML 2.5.1 §§12.3.3.6 and 12.4.9.6](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/xmi-audit-profile.mjs
```

The [Audit example](../examples/semantic/xmi-audit-profile.mjs) exports two
instances of one stereotype and reads them from primary XML. Use
`{ expandedProfiles: true }` when importing raw XML for a version 2
carrier. When importing a whole bundle, the source-bound manifest records
the carrier version. Set `completeApplications: true` for either operation
to verify required Extension roles. `maxProfileSteps` bounds work for
expanded mappings independently of the XML reader's limits.

### Local command line export and import

Choose the explicit profile when exporting a native model. The importer
reads that profile from the bundle. Both commands accept `-` for stdin
and write JSON to stdout by default.

```sh
inkstick semantic-xmi-export examples/semantic/xmi-collection.model.json \
  --profile uml-2.5.1-xmi-2.5-ptc-2014-09-21 --output-dir collection-xmi
inkstick semantic-xmi-import collection-xmi/bundle.json --output-dir collection-restored
```

Use a new output directory. The export contains numbered XML documents and
`bundle.json`. The import contains `model.json`, the passive extensions
and the import report. Each has a `manifest.json` that records sizes and
SHA-256 digests. Use `-o path.json` for a single JSON output file and
`--json` for structured error diagnostics.

### Eclipse UML2 core adapter

Use `exportEclipseUml2Xmi()` and `importEclipseUml2Xmi()` for the explicit
Eclipse UML2 `5.6.0.v20260216-0916` profile. It maps a single UML 2.5.1
resource with the declared core fields through the UML 2.5 wire namespace
used by `XMI2UMLResource.Factory.INSTANCE`.
[Eclipse UML2 5.6.0 release](https://download.eclipse.org/modeling/mdt/uml2/builds/release/5.6.0/)

```sh
node examples/semantic/eclipse-uml2-library.mjs
node examples/semantic/eclipse-uml2-library.mjs --xml
```

`getEclipseUml2XmiCapabilities().supportedFields` lists admitted metaclasses
and properties. Export and import return an adapter report with the exact
source and target editions. Primary tool XML may provide its known version
and schema hint, which the import report records. `lossMode: 'allow'` retains
the same admitted field list. Install Eclipse UML2 separately to consume the
primary XML in Eclipse.

Select the same adapter in the shared SDK artifact workflow with the
`eclipseUml2XmiProfile` constant, or pass its exact ID to the CLI.

```sh
inkstick semantic-xmi-export examples/semantic/eclipse-uml2-library.model.json \
  --profile eclipse-uml2-5.6.0-v20260216-0916-core-xmi --output-dir library-xmi
inkstick semantic-xmi-import library-xmi/bundle.json --output-dir library-restored
```

Both artifact directories include `adapter-report.json` next to their
manifest. Complete Profile and expanded-carrier options apply to the
native mapping.

## Workspaces and view bindings

A version 1 `inkstick.uml-workspace` holds a canonical model and one or more
views. Each ordered occurrence points to a model element by resource URI
and ID. Two views can show the same model element with distinct visual
parents and visibility. Association selectors bind native member Ends to
specific endpoint occurrences. [OMG UML 2.5.1 §B.2.2](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-workspace.mjs
node examples/semantic/library-workspace.mjs --json
```

Use `SemanticWorkspaceBindings.projectBindings()` to see the resolved
metaclass, native name and inherited visibility. Use
`SemanticWorkspaceRepository.beginTransaction()` to stage model and view
changes together. The repository publishes a new immutable revision when
both parts validate.

### Project a native Class view

`projectNativeClassView(workspace, viewId)` projects selected Class, Package
and Model occurrences, ordered Properties, and directed Generalization and
Dependency relations into diagram JSON. Its bindings connect presentation
IDs and member row keys to the original model identities. Visual parents
and layout direction leave semantic ownership and relationships intact.
[OMG UML 2.5.1 §§9.2.3.2 and 9.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-class-view.mjs
node examples/semantic/library-class-view.mjs --svg > library.svg
node examples/semantic/library-class-view.mjs --svg --excalidraw > library-excalidraw.svg
```

`renderNativeClassView()` returns the projection and rendered image. Set
`showAttributes: false` to omit property rows while keeping their model data.

### Show native Operation signatures

Set `showOperations: true` when projecting a UML 2.5.1 Class view. The
projection emits directly owned Operations in native order, with the
directions and typed multiplicities of Parameters. A return Parameter
appears after the parentheses. The bindings identify each Parameter and
its exact span in the signature. [OMG UML 2.5.1 §§9.6.3.1 and 9.6.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-operation-view.mjs
node examples/semantic/library-operation-view.mjs --svg > library-operations.svg
```

The [Operation option schema](../schema/operation-view-options-v1.json)
includes the optional `maxOperationSteps` bound. When an inverse membership
set leaves several Operations unordered, specify the native
`ownedOperation` order before rendering.

### Show native Interfaces and their realizations

Set `showInterfaces: true` to show selected UML 2.5.1 Interfaces with
rectangular notation. The source check requires explicit public visibility
on the native Interface Features, including those with hidden rows.
Select `showOperations: true` to include Operation rows. An
InterfaceRealization binds its implementing Class and Interface contract
and draws the triangle at the contract. [OMG UML 2.5.1 §§10.4.3–10.4.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-interface-view.mjs
node examples/semantic/library-interface-view.mjs --svg --excalidraw > lending-contract.svg
```

The [Interface option schema](../schema/interface-view-options-v1.json)
includes the `maxInterfaceSteps` bound. Use one visible occurrence per
directed endpoint in the same view.

### Display applied stereotypes and selected tags

Class projections include captions for applied stereotypes. Select a tag with
its application and Property identities in `profileDisplay.taggedValues`.
The binding reports the effective value and whether it came from the tag's
default. Use `qualifiedNames: 'always'` to display the Profile name even when
the stereotype name is unambiguous. An appearance option can hide application
captions while preserving the workspace and the underlying values.
[OMG UML 2.5.1 §12.3.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-profile-view.mjs
node examples/semantic/library-profile-view.mjs --svg > catalogue-review.svg
```

The example shows the same native Book twice. Its two captions refer to the
same stereotype application, so a single model edit updates both occurrences.

### Project native data types and enumeration literals

Set `showStructuralTypes: true` to include explicit native DataType,
Enumeration and PrimitiveType occurrences. Enumeration rows follow
`ownedLiteral` order and report each qualified literal identity.
Set `showOperations: true` to display direct signatures. The Generalization
in this example connects a catalogue DataType to its general type in a
separate model resource. [OMG UML 2.5.1 §10.2.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-structural-types.mjs
node examples/semantic/library-structural-types.mjs --svg --excalidraw > storage-types.svg
```

The [structural type option schema](../schema/structural-type-options-v1.json)
describes the shared `maxStructuralSteps` bound for selected types, rows
and relationships.

### Draw paired Association end captions

In presentation JSON, use `sourceEndLabels` and `targetEndLabels` to keep
a role caption and its multiplicity paired with the same endpoint
of the rendered edge. Use `endAdornments` for navigation and optional
whole–part notation. An end can display navigation beside an aggregation or
composition diamond. These fields describe the drawing. In a native UML
model, those facts come from the Association's member Properties.
[OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node dist/cli.js render examples/circulation-ends.json --output circulation.svg
```

### Bind binary Associations to native occurrences

Set `showAssociations: true` to project ordinary binary Associations from the
same native workspace. When a Type is displayed more than once, use
`occurrence.associationEnds` to select a visible occurrence for each qualified
member Property. Each end's binding reports its role, effective multiplicity
and the native source of navigability. The whole–part diamond appears
opposite the Property that stores the aggregation value.
[OMG UML 2.5.1 §§9.9.17.7 and 11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-association-view.mjs
node examples/semantic/library-association-view.mjs --svg > borrowing.svg
```

Use the [option schema](../schema/association-view-options-v1.json) and the
[binary end selector schema](../schema/association-end-selectors-v1.json) when
preparing a workspace. Interface and DataType-family endpoints require their
respective view options.

### Export measured Class views as UMLDI

Pass `umlDi: { resource, diagramId }` to `renderNativeClassView` to obtain a
UMLDI document with typed bounds, waypoints and bindings from the selected
renderer. Use an absolute document URI for `resource`. The bindings
identify the original classifier, member or Association Property, even when
the same model element appears in multiple views.
[OMG UML 2.5.1 §§B.2.2–B.2.5, B.7.7 and B.7.16](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-measured-umldi.mjs
node examples/semantic/library-measured-umldi.mjs --associations --excalidraw --diagram > borrowing-diagram.json
node examples/semantic/library-measured-umldi.mjs --associations --bundle > borrowing-xmi.json
```

The example exports and reopens the diagram and model through the configured
UMLDI XMI profile. The optional `maxSteps` bounds the measured-view mapping.

### Prepare a native view artifact bundle

`prepareNativeClassViewArtifacts(workspace, viewId, options)` returns the
image, workspace, projection and manifest in memory. Pass
`format: 'png'` for a Base64-encoded PNG artifact. Pass `umlDi` to add the
measured diagram document and its bindings. The manifest lists each file's
byte length and SHA-256 and records the canonical diagram and rendering
engine fingerprint.

```sh
node examples/semantic/library-view-artifacts.mjs
node examples/semantic/library-view-artifacts.mjs --png
```

Render the same workspace locally through the CLI. The output directory
is created after all artifact bytes and hashes are ready.

```sh
node examples/semantic/library-view-artifacts.mjs --workspace > loans-workspace.json
node dist/cli.js semantic-render loans-workspace.json --view loan-details \
  --show-associations --format png --output-dir loans-view \
  --umldi '{"resource":"urn:example:library-loans","diagramId":"Loans"}' --json
node dist/cli.js semantic-capabilities --class-views --json
```

The local `inkstick-mcp` server exposes the same workflow through
`inkstick_semantic_render`. Pass the parsed workspace as `workspace`,
the view ID as `view`, and any Class view options such as
`showAssociations`. Use `format: 'png'` to receive the image as a PNG
content block. The manifest and companion JSON files are included in
the same reply. `inkstick_notations` lists the supported options.

### Project Associations with three or more ends

Select both `showAssociations` and `showNaryAssociations` to draw an ordinary
Association with at least three member Properties. One diamond represents
the native Association, and each leg represents one qualified end Property.
For repeated Types or occurrences, provide an
[`associationEndBindings` array](../schema/nary-association-end-bindings-v1.json)
with one selector per end. The order of that array can differ from the
Association's `memberEnd` order.
[OMG UML 2.5.1 §§11.5.3–11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-handoff-view.mjs
node examples/semantic/library-handoff-view.mjs --svg --excalidraw > handoff.svg
```

The measured UMLDI view binds the diamond to the Association and each leg
to its native end Property. The pinned UMLDI diamond rule requires two
member ends. A view with three or more records the rule violation in
`sourceFacets`, alongside the measured geometry.
[OMG UML 2.5.1 §B.7.3.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-measured-umldi.mjs --nary --bundle > handoff-umldi-xmi.json
```

### Include inherited members and Property modifiers

Select `showInheritedMembers: true` to include inherited Property and
Operation rows. Inherited rows start with `^` and report both their
declaring classifier and the classifier shown in the view. Keep
`showOperations: true` to include Operation signatures. Select
`showMemberModifiers: true` to include qualified redefinition and
subsetting captions and the derived union modifier.
[OMG UML 2.5.1 §§9.2.3.2 and 9.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-member-view.mjs
node examples/semantic/library-member-view.mjs --svg > inherited-members.svg
```

The [member option schema](../schema/member-view-options-v1.json) describes
the shared `maxMemberSteps` bound.

### Show formal parameters and bound types

Enable `showTemplates` in a native UML 2.5.1 Class view. To include
DataType or Interface occurrences, also enable `showStructuralTypes` or
`showInterfaces`. Enable `showOperations` to see substituted Parameter
and return Types in Operation rows.

The template box lists formal parameters in their native order. Classifier
formals can show constraints and reference defaults. Scalar formals and their
default values require explicit qualified Types. A partial binding leaves
unsupplied formals without defaults visible as `unbound`. In
`projection.json`, `templates` describes each signature and binding.
`templateMembers` connects effective row Types to the source Feature or
Parameter. The workspace retains its original records and references.

The signature box and in-heading binding expression follow UML 2.5.1
§§7.3.4 and 9.3.4. The effective rows use the intermediate Classifier
semantics of §9.3.3.1. [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

From a built checkout, render a catalogue with a Classifier formal and
a defaulted integer formal. The output directory must be new.

```sh
node examples/semantic/catalogue-template-view.mjs --workspace > catalogue-templates.json
node dist/cli.js semantic-render catalogue-templates.json --view catalogue-templates \
  --show-templates --show-operations --output-dir catalogue-view
```

For MCP, pass `showTemplates: true` to `inkstick_semantic_render`.
`maxTemplateViewSteps` bounds selected header and row work across the
view and defaults to 100000.
[Template options schema](../schema/template-view-options-v1.json)

### Show Property and Parameter defaults

Enable `showMemberValues` to render Boolean, Integer, UnlimitedNatural,
Real, String and Null literals in Property and Parameter rows. Use
`showOperations` to include Parameter rows with direction, stream,
exception and effect. `showInheritedMembers` also shows defaults on
inherited rows. `showTemplates` resolves a bound row and its literal
default against the effective Classifier types.

The `memberValues` sidecar identifies each source member and default
by resource and local ID. `scalarStored` distinguishes an omitted
literal scalar from an explicit value such as `false`. Literal
cardinality describes the denotation. Stored defaults and their
multiplicities are validated through the model's native rules. Custom
domains require qualified Type evidence. A cross-numeric assignment
that needs conversion is reported as inconclusive. Opaque defaults
stay passive.

The rows follow UML 2.5.1 §§9.4.4 and 9.5.4, with scalar notation from
§8.2.4 and Parameter flag meanings from §9.9.13.
[OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/parcel-defaults.mjs --workspace > parcel-defaults.json
node dist/cli.js semantic-render parcel-defaults.json --view parcel-defaults \
  --show-member-values --show-operations --show-inherited-members --output-dir parcel-view
```

The MCP argument is `showMemberValues: true`. Set `maxValueSteps` to
bound selected value checks and formatting across the view.
[Member-value options schema](../schema/member-value-options-v1.json)

### Draw a native AssociationClass

Enable `showAssociations` and `showAssociationClasses` to draw a binary
native UML 2.5.1 AssociationClass. The member box and Association path share
one qualified model identity. Each end retains its Property identity and can
select a particular occurrence through `associationEnds`. The
`associationClasses` sidecar records the box, path and undirected attachment.

A stereotype application's active Class role puts its caption on the member box.
An active Association role puts the caption on the path. The box supports the
same selected attributes, Operations and literal member defaults as a Class.
[OMG UML 2.5.1 §§11.5.4, 11.8.2.4 and 12.4.9.6](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-loan-class.mjs --workspace > loan-class.json
node dist/cli.js semantic-render loan-class.json --view loan-details \
  --show-associations --show-association-classes --show-operations --show-member-values \
  --output-dir loan-class-view
```

Use the same Boolean options in the SDK and in `inkstick_semantic_render`.

To include measured UMLDI for the same view, pass
`--umldi '{"resource":"urn:example:loan-diagram","diagramId":"Loan"}'`.
The bundle links the attachment from the measured Association path to the
Classifier shape and records its waypoints. Both the path and the attachment
refer to the native AssociationClass.
[OMG UML 2.5.1 Annex B §B.7.16](https://www.omg.org/spec/UML/2.5.1/PDF)

### Show native qualifier rows

Use `showAssociations` and `showAssociationQualifiers` for selected
binary native ends. The qualifier box follows the visible occurrence of
the Classifier at the owning `memberEnd`. Rows preserve the order of the
native `qualifier` references, and each row binds its Property, optional
Type, and literal multiplicity in the projection. Edits to names, bounds
or row order retain the identity of surviving qualifier Properties.

Qualifier rows follow UML 2.5.1 §11.5.4. Initial value expressions are
reported as unsupported, and competing inverse-only rows require an explicit
native order. The shared `maxAssociationSteps` budget covers these checks.
[OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-qualified-loans.mjs --workspace > qualified-loans.json
node dist/cli.js semantic-render qualified-loans.json --view loan-details \
  --show-associations --show-association-qualifiers --output-dir qualified-loan-view
```

Use `showAssociationQualifiers: true` in `inkstick_semantic_render` or the SDK.

### Show derived, subsetted, and redefined ends

Enable `showAssociationEndModifiers` with `showAssociations` to render
derived and union marks and qualified subsetting and redefinition captions.
The projection retains the real end name, target Property identities, and
native redefinition decisions alongside the composed caption. Invalid
redefinitions report their native diagnostic. This option composes with
native qualifier rows and AssociationClass paths.
[OMG UML 2.5.1 §§9.5.4 and 11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-end-modifiers.mjs --workspace > end-modifiers.json
node dist/cli.js semantic-render end-modifiers.json --view loan-details \
  --show-associations --show-association-qualifiers --show-association-end-modifiers \
  --output-dir end-modifier-view
```

### Show Association end ownership

Enable `showOwnershipDots` with `showAssociations` to distinguish
Classifier-owned and Association-owned ends. The dot touches the Classifier
typed by the end, and its owning Classifier is at the opposite end. For a
qualified end, the dot sits at the join between the qualifier box and
Classifier. Navigation and aggregation keep their own marks.
[OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/semantic/library-end-modifiers.mjs --workspace > loan-ownership.json
node dist/cli.js semantic-render loan-ownership.json --view loan-details \
  --show-associations --show-association-qualifiers --show-association-end-modifiers \
  --show-ownership-dots --output-dir loan-ownership-view
```

Add `--umldi '{"resource":"urn:example:loan-end-diagram","diagramId":"Ends"}'`
to the ownership example to include measured qualifier boxes and ownership
dots. The box and dot refer to the real native end Property. The label
holds the measured text, with a binding for each native qualifier row.
These records use the generic shapes and labels in UML 2.5.1 Annex B
§§B.7.22 and B.7.30.
[OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

### Inspect native documents

`inspectNativeDocument` accepts a native model, workspace or UMLDI
document, either as JSON text or as passive data. It reports the applicable
facets, structured diagnostics and counts. A result with status `partial`
records the checks that ran. An `inconclusive` result carries the reported
work limit or other missing evidence.

For a model or workspace, `valueQueries`, `redefinitionChecks`,
`templateTransfers` and `classifierCompositions` select additional
queries. The workspace report includes the model report and checks the
view bindings in the same document. Use `diagramRules: true` on a UMLDI
document to inspect the pinned diagram rules.

```sh
node examples/semantic/inspect-catalogue.mjs
node examples/semantic/inspect-catalogue.mjs --json
```

Run the same selected queries through the CLI using qualified references.
The CLI exit codes are `0` for partial, `1` for rejected and `2` for
inconclusive.

```sh
node examples/semantic/catalogue-template-view.mjs --workspace |
  node dist/cli.js semantic-inspect - --json --template-transfers \
    '[{"resource":"urn:example:catalogue-templates","ref":"BookBinding"}]'
```

In stdio MCP, call `inkstick_semantic_inspect` with the native document in
`model` and optional query fields such as `templateTransfers`. The tool
also accepts `profileEdits` and returns the edited snapshot and its report.
Pass an explicit edit array to request `completeApplications`.

### Compare PackageMerge characteristics

`mergePackageCharacteristics` combines explicitly matched Classifier
or Property facts. Multiplicity bounds stay exact decimal strings.
When matching Types, `selectPackageMergeType` follows declared
Generalizations and reports a choice when several incomparable common
supertypes remain. `packageMergeOrder` checks merge and containment
cycles and puts dependencies before receivers.

```sh
node examples/semantic/package-merge-characteristics.mjs
```

The native scalar rules follow UML 2.5.1 §12.2.3.3. The edition-selected
`source22PackageMergeCharacteristics` evaluates interpreted UML 2.2
Infrastructure facts under §11.9.3 of that edition.
[OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)
[OMG UML 2.2 Infrastructure](https://www.omg.org/spec/UML/2.2/Infrastructure/PDF)

For native records, `NativePackageMergeIndex.dependencyOrder` follows
the selected receiving Package and its qualified merge dependencies.
`matchedCharacteristics` checks the given pair's name and metatype and
resolves its recorded values and edition defaults. Each report carries
both inputs and their combined scalar characteristics. A pair that fails
inspection returns a native diagnostic for the selected record.

```sh
node examples/semantic/parcel-package-merge.mjs --model > parcel-merge.json
node dist/cli.js semantic-inspect parcel-merge.json --json --package-merge-traits \
  '[{"receiving":{"resource":"urn:example:parcel-merge","ref":"publicCapacity"},"merged":{"resource":"urn:example:parcel-merge","ref":"internalCapacity"}}]'
```

Send `packageMergeTraits` with the same reference pairs to the SDK
inspection function or to `inkstick_semantic_inspect`.

`expandPackageMergeTree` builds an immutable copy plan using a caller's
graph adapter. The plan retains origin IDs, receiver order and each
child's ownership role. Match keys come from the adapter's namespace and
metatype rules. The adapter can exclude roles that its transformation
will synthesize. Run the graph-only example to inspect the combined
Order and its two source identities.

```sh
node examples/semantic/package-copy-plan.mjs
```

`NativePackageMergeIndex.expand` returns a separate copied Package,
its versioned document and an origin-to-copy map. The result also
records synthesized bounds, Type choices and selected redefinition and
subsetting evidence. A caller can supply a result resource URI and
qualified `typeChoices` for an ambiguous common supertype.

Use `normalize` to return a model revision that retains the receiving
Package and its existing members' identities. The result identifies the
consumed directives and keeps the source snapshot. Both methods are
read-only queries on the input index.

```sh
node examples/semantic/parcel-package-expansion.mjs
node examples/semantic/parcel-package-expansion.mjs --normalize
```

The SDK and MCP inspection field `packageMergeExpansions` accepts either
a receiving Package reference or an object with `receiving`, optional
`mode` and qualified `typeChoices`. The default mode is `copy`.
For a normalized revision, set `mode` to `normalize`.

```sh
node examples/semantic/parcel-package-expansion.mjs --model |
  node dist/cli.js semantic-inspect - --json --package-merge-expansions \
    '[{"receiving":{"resource":"urn:example:parcel-merge","ref":"Dispatch"},"mode":"normalize"}]'
```

### Check native Activity facts

Build the package, then run the parcel example.

```sh
node examples/semantic/parcel-activity-inspection.mjs
```

`NativeActivityIndex` looks up an Activity's native containment using
qualified references. Its report includes source rule IDs and locations for
selected checks on Activity edges, parameters, groups, and ObjectNodes. With
`controlNodeChecks: true`, it also checks selected control nodes and decision
input signatures. The default report omits those checks.

ObjectFlow checks follow control nodes to the nearest object endpoints, where
the declared Types and bounds are available. The report keeps published
`DecisionNode` expressions and their separate prose obligations visible when
they disagree. These checks follow [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)
§§15.2.3.4, 15.3.3.6, 15.4.3.1, and the metaclass constraints in §15.7. A
`pass-facet` result covers the reported static rules. An exhausted work budget
or unavailable interpretation yields `inconclusive`.

Request the same report through the CLI with JSON output, or call
`inkstick_semantic_inspect` with the model and `controlNodeChecks: true`.
Use `--activity-checks` or `activityChecks: true` to select the base Activity
rules.

```sh
node examples/semantic/parcel-activity-inspection.mjs --model |
  node dist/cli.js semantic-inspect - --json --control-node-checks
```

### Inspect Action boundaries and Pins

```sh
node examples/semantic/parcel-action-queries.mjs
```

The barcode scanner is a StructuredActivityNode containing an Action with
its own input and output Pins. Its `sourceNodes` and `targetNodes` examine the
direct boundary. `allOwnedNodes` walks the nested Action structure and
includes its Pins. `allActions` visits the contained Actions and stops at a
LoopNode or ConditionalNode. Each `NativePinIndex.queryMany` result includes
the native operation ID and source path. See §§16.14.15, 16.14.30 and 16.14.55.
[OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

`NativePinIndex.inspect` checks selected Pin flags and boundary-edge rules.
The example declares Pin uniqueness explicitly, as required by the native
Pin constraint. Node requests use passive JSON and share a traversal budget.
See §§16.14.24, 16.14.32, 16.14.33 and 16.14.55.
[OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

### Inspect loop variables and conditional results

```sh
node examples/semantic/parcel-structured-checks.mjs
```

The loop example checks an initial label, loop variable, body output and
result at the same stored position. A body output Type may conform to the
loop variable Type. The initial and result Pins use exact Type identities
and bounds. The conditional example checks the Clause's Boolean decider and
pairs each body output with an equally positioned result Pin. Both reports
carry the metamodel rule IDs and source locations. See §§16.14.11, 16.14.15,
and 16.14.30. [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

Inspect these reports from a versioned model through the SDK, CLI or MCP.
Use `--loop-checks`, `--conditional-checks`, and `--pin-checks` with
`--json`. The SDK and `inkstick_semantic_inspect` accept the corresponding
Boolean options `loopChecks`, `conditionalChecks`, and `pinChecks`.

```sh
node examples/semantic/parcel-structured-checks.mjs --conditional-model |
  node dist/cli.js semantic-inspect - --json --conditional-checks
node examples/semantic/parcel-action-queries.mjs --model |
  node dist/cli.js semantic-inspect - --json --pin-checks \
    --node-queries '[{"node":{"ref":"scan"},"query":"sourceNodes"}]'
```

Pass `nodeQueries` as an array of `{node, query}` records in the SDK or MCP.
Unqualified references are resolved within the model's sole resource when
there is one. Use `{resource, ref}` to select a node in a multi-resource model.

### Project a native Activity workspace

The parcel example projects the same native Activity as an overview and a
partitioned view. Inspect its qualified node and flow bindings with the
SDK and use the `--workspace` example option to save the model and both
views. [Native Activity view guide](native-activity-views.txt)

```sh
node examples/semantic/parcel-activity-view.mjs
```

### Evaluate native literal values with fUML

```sh
node examples/semantic/parcel-literals.mjs
```

The example passes a native UML 2.5.1 model and an explicit fUML 1.4
environment to `NativeFumlLiteralEvaluator`. It evaluates Boolean, Integer,
Real, String, UnlimitedNatural, and Null literal records. The tracking number
and Real exponent retain their exact strings. Each result identifies the
native literal, the typed value, and the source methods visited.

Use a native PrimitiveType on the literal or provide an ordered
`builtInTypes` list. The evaluator checks the explicit Type first and uses
the first matching built-in name otherwise. A Null literal returns `null`
without a Type lookup. These rules follow §§8.3.2 and 8.4.2, including
`LiteralEvaluation.getType` and `ExecutionFactory.getBuiltInType`.
[OMG fUML 1.4](https://www.omg.org/spec/FUML/1.4/PDF)

`evaluateMany` shares the work, trace-event, and output-character limits.
It returns the full immutable result array after the batch succeeds.
Source method IDs, paths and hashes come from the normative Semantics model.
The transport hash identifies a one-ampersand XML escape used to read those
facts. [OMG fUML 1.4 Semantics model](https://www.omg.org/spec/FUML/20180501/fUML_Semantics.xmi)

### Evaluate native structured values with fUML

```sh
node examples/semantic/parcel-values.mjs
```

`NativeFumlValueEvaluator` also evaluates selected `InstanceValue` records
whose instance is classified by a DataType or denotes an EnumerationLiteral.
The parcel example initializes the inherited `scans` property and reads two
marked Slot values in their stored order. A Null literal yields no value in
the Slot sequence. Enumeration results identify both the Enumeration and its
literal.

The rules follow fUML 1.4 §§8.5.2.1, 8.6.2.3, 8.6.2.4, and 8.6.2.11.
Nested native queries and literal visits share the evaluator's budget.
[OMG fUML 1.4](https://www.omg.org/spec/FUML/1.4/PDF)

For an explicit inspection report, pass the same request to
`inspectNativeDocument` or the MCP tool `inkstick_semantic_inspect` as
`fumlEvaluations`. The CLI accepts its JSON through `--fuml-evaluations`.

```sh
node examples/semantic/parcel-values.mjs --model > parcel-values.json
node dist/cli.js semantic-inspect parcel-values.json --json \
  --fuml-evaluations "$(node examples/semantic/parcel-values.mjs --request)"
```

### Store, copy, and query fUML execution parameters

```sh
node examples/semantic/parcel-parameters.mjs
```

`NativeFumlExecutionParameters` retains an immutable snapshot of parameter
values for its native model. Pass qualified Parameter identities to
`setParameterValue`, `getParameterValue`, and `copyParameterValue`, or run
a bounded batch with `apply`. Setting replaces the values of the matching
Parameter. A copy retains the native Type identities and creates detached
Value records. A missing lookup returns `null`. Setting an empty array
creates an existing ParameterValue with zero values.

Output filtering selects `inout`, `out`, and `return` and uses the native
default `in` for omitted directions. The report preserves each operation's
result and source trace. A failed command leaves the committed state
available. See §§8.8.2.7 and 8.8.2.13. [OMG fUML 1.4](https://www.omg.org/spec/FUML/1.4/PDF)

### Evaluate object references in an explicit fUML locus

```sh
node examples/semantic/parcel-locus.mjs
```

`NativeFumlLocusEvaluator` extends value evaluation with a qualified runtime
reference for each allocated object. Give the locus an explicit identifier.
The example allocates a Parcel with its typed Slot value and creates an
ActivityExecution with an empty parameter state. The result records both
the evaluated references and the immutable locus snapshot.

A batch shares the native work and object capacity. Failed allocation
leaves the prior snapshot and identifier counter available. If a configured
InstanceSpecification has several classifiers that can select different
factory branches, supply a qualified `locus.classifierChoices` entry with
`instance` and `first` references. See fUML 1.4 §§8.3.2.8 and 8.5.2.1.
[OMG fUML 1.4](https://www.omg.org/spec/FUML/1.4/PDF)

Pass the request as `fumlEvaluations` to the SDK or MCP inspection entry
point for a single report containing the evaluations and `fumlLocus`.

```sh
node examples/semantic/parcel-locus.mjs --model > parcel-locus-model.json
node dist/cli.js semantic-inspect parcel-locus-model.json --json \
  --fuml-evaluations "$(node examples/semantic/parcel-locus.mjs --request)"
```

### Execute selected native Activity flows with fUML

```sh
node examples/semantic/parcel-execution.mjs
```

`NativeFumlActivityExecutor.executeBehavior` takes a qualified Activity and
one binding for each input or inout Parameter. Each binding identifies
native ValueSpecifications. The example sends the exact tracking number
through an ObjectFlow fork to two output Parameters. A separate ControlFlow
runs from an InitialNode to a FlowFinalNode.

Direct ActivityParameterNode, InitialNode, MergeNode, ForkNode, FlowFinalNode
and ActivityFinalNode activations are available. Results preserve token
holders, offers, source trace, and chosen native ordering. A ForkedToken
retains its base token and offer count across withdrawals. Supply complete
native node or edge permutations to select a different permitted order.
See fUML 1.4 §§8.9.2.1–8.9.2.6 and §§8.9.2.12–8.9.2.17.
[OMG fUML 1.4](https://www.omg.org/spec/FUML/1.4/PDF)

With flows, set `edgeTakePolicy: "pdf-1.4-noarg"`. The PDF operation in
§8.9.2.1 drains the offers. The XMI body references an undeclared
`maxCount`. The trace identifies the chosen PDF method and records
the disagreement.

The invocation returns the output values, the state before destruction,
and the retained locus after the temporary execution is removed.
`activate` instead accepts a native InstanceValue and returns its selected
activation snapshot. Run the example with `--activate` to see that result.

Select the same invocation with `fumlExecution` in
`inspectNativeDocument` or `inkstick_semantic_inspect`. Use
`--fuml-execution` with a JSON request in the CLI.

```sh
node examples/semantic/parcel-execution.mjs --model > parcel-execution-model.json
node dist/cli.js semantic-inspect parcel-execution-model.json --json \
  --fuml-execution "$(node examples/semantic/parcel-execution.mjs --request)"
```

### Project native StateMachine views

The locker example uses two native Regions, a history Pseudostate, a
guarded Transition, and an internal Transition row. Inspect its
qualified bindings before rendering.
[Native StateMachine view guide](native-state-views.txt)

```sh
node examples/semantic/locker-state-machine.mjs
```
