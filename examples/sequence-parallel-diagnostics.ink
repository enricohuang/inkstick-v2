@startuml
!pragma teoz true
participant Desk
participant Dock
Desk -> Dock : Reserve collection
  & Dock --> Desk : Show conflicting reply
Desk -> Dock : Continue after both
@enduml
