<script setup>
import figure1 from '../docs/previews/profile.png';
</script>

# Profile diagrams

Use a Profile diagram when a modeling team needs a shared set of stereotypes for speaking about standard UML elements. This vocabulary defines Audited and a more specific Critical stereotype.

## Define an audit vocabulary

Run the command from the [built checkout](./quickstart.md). This example uses drawing JSON.

<<< ../examples/profile.json

```sh
node dist/cli.js render examples/profile.json --renderer inkstick --scale 2 --no-metadata -o output/profile.png
```

<DiagramFigure :src="figure1" :width="470"
  alt="The Critical stereotype specializes Audited. Audited has an owner attribute and two solid Extension heads pointing to Class and Component."
  caption="Trace the filled heads to the compatible base metaclasses. The hollow triangle points to the general stereotype Audited." />

Set `kind` to `stereotype` for the vocabulary you define and
`metaclass` for a UML base type you reference. Audited has an `owner`
attribute and a displayed constraint. Each `extension` points from its
stereotype ID toward a metaclass ID. The separate `generalization` edge
lets Critical specialize Audited.

The chart describes the extension definitions. For a native application,
choose one active base role for each stereotype instance from the
compatible candidates. For example, an application of Audited to a
Component chooses the Component role. Use the native modeling guide to
declare, apply, and inspect stereotypes on model elements.
[OMG UML 2.5.1 §§12.3.4 and 12.4.9.5](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[Native Profile walkthrough](https://github.com/enricohuang/inkstick-v2/blob/main/docs/semantic-resources.md#native-profile-declarations)
