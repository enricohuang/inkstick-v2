@startuml
!pragma teoz true
participant Desk
participant Dock
participant Office
participant Ledger
Desk -> Dock : Reserve collection
& group Archive intake
  Office -> Ledger : Register the manifest
end
== Release ==
& Desk -> Dock : Send the release notice
Dock --> Office : Handoff complete
@enduml
