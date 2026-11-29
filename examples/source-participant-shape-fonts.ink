@startuml
title Dispatch triage
skinparam ActorFontColor #28546d
skinparam QueueFontSize 22
skinparam queue {
  FontName Courier
}
skinparam EntityStereotypeFontColor #8e3a60
actor "Gate coordinator" as Gate
queue "Review queue" as Queue
entity "Receipt ledger" as Receipt <<reviewed>>
Gate -> Queue : Queue the inspection
Queue -> Receipt : Retain the result
@enduml
