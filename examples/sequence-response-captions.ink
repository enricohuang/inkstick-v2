@startuml
participant Desk
participant Tray
Desk -> Tray: Verify the signed receipt
Desk <-- Tray: Return the filed copy
Tray --> Desk: Send an authorization copy
skinparam responseMessageBelowArrow true
@enduml
