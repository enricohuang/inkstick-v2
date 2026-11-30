@startuml
state Begin <<start>>
state Select <<choice>>
state Inspect <<Staff>>
state Complete <<end>>
Begin --> Select
Select --> Inspect : [needs inspection] / reserve station
Select --> Complete : [direct pickup]
Inspect --> Complete : sign
@enduml
