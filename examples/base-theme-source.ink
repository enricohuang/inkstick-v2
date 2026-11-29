@startuml
theme chalk
title Inspection dispatch
participant "Quay operator" as Operator
participant "Registry desk" as Desk
Operator -> Desk: Request inspection
... Awaiting clearance ...
Desk --> Operator: Dock released
@enduml
