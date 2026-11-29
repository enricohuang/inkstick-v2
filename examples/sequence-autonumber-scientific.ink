@startuml
participant "Telemetry desk" as Desk
participant "Count verification" as Review
autonumber 12450 100 "0.0E00"
Desk -> Review : Record the lower estimate
Review --> Desk : Confirm the upper estimate
autonumber 999950 "0.00E0"
Desk -> Review : Carry the rounded estimate into the next power
autonumber 12000006 "##0.000E0"
Review --> Desk : Record the engineering estimate
@enduml
