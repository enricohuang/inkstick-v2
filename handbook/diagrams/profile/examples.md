<script setup>
import retention from '../../../docs/previews/profile-retention.png';
import figure1 from '../../../docs/previews/profile.png';
</script>

# Profile diagrams — Examples and use cases

[Overview](../../profile.md) · [Syntax reference](./syntax.md) · **Examples**

- [Define an audit label for two kinds of UML element](#define-an-audit-vocabulary)
- [Add a retention rule to a file](#define-a-retention-rule-for-artifacts)

Run the commands from the root of the [built checkout](../../quickstart.md).

## Define an audit vocabulary

<DiagramFigure :src="figure1" :width="470"
  alt="The Critical stereotype specializes Audited. Audited has an owner attribute and two solid Extension heads pointing to Class and Component."
  caption="The filled arrowheads show what Audited can label. The hollow triangle shows that Critical is a kind of Audited." />

Find Audited first. Its `owner` row shows the information this label
adds. The constraint underneath states the rule about that owner.
Then follow the two lines with filled heads to Class and Component.
These lines are **Extensions**, one for each kind of element the
stereotype can label. The hollow triangle from Critical to Audited is
the same generalization mark used in the [Class chapter](../../class.md).

In the JSON, look for the edge with `"from": "audit"`, `"to": "class"`,
and `"kind": "extension"`. Its tip points to Class, one of the UML types
Audited can label. The Profile calls these UML types **metaclasses**.

<<< ../../../examples/profile.json

```sh
node dist/cli.js render examples/profile.json --renderer inkstick --scale 2 --no-metadata -o output/profile.png
```

The figure shows the choices available to a modeler. When applying
Audited to an actual component through the native modeling API, select
the Component role for that application. Each stereotype instance uses
one compatible role. The native guide shows how to declare, apply, and
inspect it.
[OMG UML 2.5.1 §§12.3.4 and 12.4.9.5](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[Native Profile walkthrough](https://github.com/enricohuang/inkstick-v2/blob/main/docs/semantic-resources.md#native-profile-declarations)

## Define a retention rule for artifacts

Require a positive retention period when a file carries the Retained stereotype. Define the label for the UML kind Artifact.

<<< ../../../examples/profile-retention.json

```sh
node dist/cli.js render examples/profile-retention.json --renderer inkstick --scale 2 --no-metadata -o output/profile-retention.png
```

<DiagramFigure :src="retention" :width="370"
  alt="Retained contains an integer retentionDays field and a rule that it is greater than zero. The Extension points to Artifact."
  caption="One Extension identifies Artifact as the kind of element Retained can label." />

Read `retentionDays` as a value an application can supply. The line
in braces shows the rule in the drawing. To record a value on a real
model element, use a native stereotype application. The
[locker application example](https://github.com/enricohuang/inkstick-v2/blob/main/examples/semantic/locker-profile-application-authoring.mjs)
applies a shared label to two instances with different compatible roles.
Run it from the built checkout to see the projected label and tag.

```sh
node examples/semantic/locker-profile-application-authoring.mjs
```

The line `«Tracked» {urgency = priority}` shows a label and a specific
value. The fields under `instances` in that example select one role
for each application.
