@startuml
title [[https://example.org/dispatch Open the dispatch checklist]]
participant "Loading desk" as Desk
participant "Dispatch office" as Office
Desk -> Office : Confirm loading slot
Office --> Desk : Gate C at 08:10
@enduml
