@startuml
title Confirm seal metadata
participant Planner
participant "Dock%tab()A" as Dock
Planner -> Dock: Code%tab()Seal%tab()Batch
Dock --> Planner: **Seal**%tab()verified
@enduml
