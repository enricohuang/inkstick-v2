@startuml
title Gate release checklist
participant "Inspection desk" as Desk order 2 [[https://example.org/dispatch{Dispatch checklist}]] #d6e8fa
actor "Gate supervisor" as Gate #palegreen|darkseagreen
Desk -> Gate : Verify cargo placement
Gate --> Desk : Open Gate C
@enduml
