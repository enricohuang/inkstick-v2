@startuml
skinparam diagram {
  BorderColor #865c47|#3b6f76
  BorderThickness 2
}
skinparam diagramBorderThickness 4.5
title Reservation review
participant Clerk
participant Desk
Clerk -> Desk: Reserve equipment
Desk --> Clerk: Confirm slot
@enduml
