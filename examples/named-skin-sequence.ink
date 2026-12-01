@startuml
skin rose
title Receipt verification
actor Reviewer
participant Desk
database Archive
Reviewer -> Desk : Submit receipt
activate Desk
Desk -> Archive : Check signature
Archive --> Desk : Confirmed
note over Desk : Record decision
deactivate Desk
Desk --> Reviewer : Hand back receipt
@enduml
