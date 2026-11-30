@startuml
skinparam actorStyle hollow
actor "Library member" as Member
participant "Tool desk" as Desk
Member -> Desk: Scan library card
Desk --> Member: Confirm wrench checkout
newpage Return the tool
Member -> Desk: Present socket wrench
Desk --> Member: Close the loan
@enduml
