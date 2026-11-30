# Leading dashes in compact Class names

A bare Class name or alias can start with a dash. Use the source name
again when connecting the classifier.

```plantuml
class "Pickup desk" as -Desk
class -Intake.Dock
-Desk -> -Intake.Dock : send the package
```

The compiled graph uses a safe canonical ID for each dash-prefixed
name. Its `qualifiedName` retains the written name segments, and a
quoted display caption remains available independently. A later
segment may begin with a dash in a declaration. Quote that qualified
name when using it as a relationship endpoint.

A line such as `-Desk -> Warehouse` can select the Class reader. A bare
`-Desk` begins an Activity list. Within an Activity, a leading dash on
a list row introduces an action. To set private classifier visibility,
put the dash before the declaration keyword, as in `-class Desk`.

Run `npm run examples -- source-leading-dash-names` for the
[full example](../examples/source-leading-dash-names.ink).

[PlantUML Class relations](https://plantuml.com/class-diagram#relations-between-classes)
· [PlantUML Activity action lists](https://plantuml.com/activity-diagram-beta)
