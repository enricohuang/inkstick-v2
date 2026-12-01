@startuml
set namespaceSeparator ::
component "Intake desk" as Intake
component "Review queue" as Review
Intake --> Review::ready
Intake ..> Review : verify::clear
@enduml
