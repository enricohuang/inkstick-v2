# Relationship box attachments

Run `npm run examples -- association-box`. The example attaches an
inspection record to the relationship between a parcel and its scan.

In a Class or Object view, use `associationAttachment: { node: 'Record' }`
on the relationship. The node must be a declared box. The tether starts
on the measured relationship path and ends on the box border. Both
relationship endpoints and the box's own kind stay intact. A builder
accepts the same object in the final `connect()` argument.

Use `associationClass` to declare the formal UML association-class view.
If a relationship has both fields, the two references must identify the
same box. Removing an attached presentation box leaves the underlying
relationship available. Drawing XMI retains the attachment as passive
metadata, and the Class HTML catalog includes the attached box in the
relationship's references.

[Runnable example](../examples/association-box.json) · [OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Class, Association classes](https://plantuml.com/class-diagram)
