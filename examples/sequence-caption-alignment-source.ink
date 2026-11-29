@startuml
participant Desk
participant Tray
skinparam sequenceMessageAlign direction
Desk -> Tray: Verify the signed receipt
Desk <-- Tray: Return the archived copy
Desk -> Desk: File the receipt
@enduml
