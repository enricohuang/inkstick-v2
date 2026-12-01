@startuml
title Intake review
usecase "Approve dispatch" as Approve
component "Intake desk" as Intake
rectangle "Review area" as ReviewArea {
  portin "Transfer window" as intake
}
Intake --> intake : Request review
intake --> Approve : Forward the signed sheet
@enduml
