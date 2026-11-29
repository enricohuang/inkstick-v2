@startuml
stack "Approved batches" as Tray {
  file "Dispatch receipt" as Receipt
}
artifact "Shipment manifest" as Manifest
Tray -right-> Manifest : attach the signed batch
@enduml
