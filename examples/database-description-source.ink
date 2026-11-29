@startuml
folder "Signed receipts" as Receipts {
  database "Audit archive" as Audit
}
artifact "Approved batch" as Batch
Batch -right-> Audit : archive the signed copy
@enduml
