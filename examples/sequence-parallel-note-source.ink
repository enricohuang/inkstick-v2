@startuml
!pragma teoz true
participant Desk
participant Dock
participant Ledger
Desk -> Dock : Pick up shipment
& rnote over Ledger #LightBlue : File the dispatch receipt
Desk -> Ledger : Report the pickup
& note over Dock
Check the receipt against the manifest
end note
Ledger --> Desk : Filed
@enduml
