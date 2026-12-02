<script setup>
import audit from '../docs/previews/profile.png';
</script>

# Profile diagrams

How can a team mark model elements that must be audited? A UML
**Profile** defines reusable labels and the extra information they
carry. One of these labels is a **stereotype**. The diagram shows
what kinds of UML element can carry each label.

**Overview** · [Syntax reference](./diagrams/profile/syntax.md) · [Examples and use cases](./diagrams/profile/examples.md)

## Define an audit vocabulary

Find Audited and read its `owner` row. That is a value the label adds.
The filled arrowheads at **Class** and **Component** mark
**Extensions**, which say Audited is available for those kinds of
element. Critical points to Audited with a hollow triangle, showing
it is a more specific stereotype.

<DiagramFigure :src="audit" :width="470"
  alt="Audited adds an owner row and has filled Extension heads at the Class and Component metaclasses. Critical specializes Audited."
  caption="The Extension arrows point to the kinds of element Audited can label." />

This is a definition of the available choices. An application to a
particular element selects one compatible Extension role for that
stereotype instance. A [Class diagram](./class.md) can show what
a particular domain class describes.
[Run the audit vocabulary example](./diagrams/profile/examples.md#define-an-audit-vocabulary).
[OMG UML 2.5.1 §§12.3.4 and 12.4.9.5](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

Does the Extension ending at Component mean every component is already marked Audited?

::: details Read the answer
The filled arrow identifies Component as an eligible kind of element. Applying Audited to a particular component is a separate modeling step. The hollow triangle on the Critical line describes specialization.
:::
