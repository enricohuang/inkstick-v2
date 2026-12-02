<script setup>
import figure1 from '../docs/previews/profile.png';
</script>

# Profile diagrams

How can everyone on a team mark the model elements that must be audited?
A Profile defines a shared vocabulary for labeling standard UML elements
and giving those labels extra information. One such label is called a
**stereotype**. Here Audited adds an owner, and Critical is a more
specific kind of Audited.

## Define an audit vocabulary

Run the command from the [built checkout](./quickstart.md). In the
complete JSON below, find the edge with `from: "audit"` and
`to: "class"`. Its kind, `extension`, says that Audited can be applied
to an element of the UML type Class. A UML type such as Class is called
a **metaclass** in the Profile.

<<< ../examples/profile.json

```sh
node dist/cli.js render examples/profile.json --renderer inkstick --scale 2 --no-metadata -o output/profile.png
```

<DiagramFigure :src="figure1" :width="470"
  alt="The Critical stereotype specializes Audited. Audited has an owner attribute and two solid Extension heads pointing to Class and Component."
  caption="Trace the filled heads to the compatible base metaclasses. The hollow triangle points to the general stereotype Audited." />

Find Audited first. Its `owner` row shows the information this label
adds. The constraint underneath states the rule about that owner.
Then follow the two lines with filled heads to Class and Component.
These lines are **Extensions**, one for each kind of element the
stereotype can label. The hollow triangle from Critical to Audited is
the same generalization mark used in the [Class chapter](./class.md).

The figure shows the choices available to a modeler. When applying
Audited to an actual component through the native modeling API, select
the Component role for that application. Each stereotype instance uses
one compatible role. The native guide shows how to declare, apply, and
inspect it.
[OMG UML 2.5.1 §§12.3.4 and 12.4.9.5](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[Native Profile walkthrough](https://github.com/enricohuang/inkstick-v2/blob/main/docs/semantic-resources.md#native-profile-declarations)
