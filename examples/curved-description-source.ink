@startuml
cloud "Document network" as Network {
  file "Approved receipt" as Receipt
}
queue "Review outbox" as Outbox
artifact "Signed batch" as Batch
Network -right-> Outbox : submit the approved receipt
Outbox -right-> Batch : group the signed records
@enduml
