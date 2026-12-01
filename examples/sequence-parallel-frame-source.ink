@startuml
!pragma teoz true
participant Desk
participant Dock
participant Office
participant Ledger
group Reserve the bay
  Desk -> Dock : Schedule collection
end
& group Prepare the receipt
  Office -> Ledger : File the manifest
end
Dock -> Office : Consolidate the handoff
@enduml
