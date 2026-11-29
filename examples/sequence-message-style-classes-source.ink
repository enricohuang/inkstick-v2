@startuml
participant "Intake desk" as Desk
participant "Records room" as Records

Desk -> Records ++ #lightblue <<filing>> <<receipt>> [[https://example.org/records]] : File the signed release
return Confirmed

newpage Archive
Records --> Desk <<receipt>> : Return the marked copy
@enduml
