@startuml
title Receiving bay plan
skinparam ActorFontColor #28546d
skinparam QueueFontSize 22
skinparam queue {
  FontName Courier
}
node Warehouse
actor "Shift coordinator" as Coordinator
queue "Inspection queue" as Queue
Warehouse -- Coordinator : confirm assignment
Coordinator -- Queue : stage the shipment
@enduml
