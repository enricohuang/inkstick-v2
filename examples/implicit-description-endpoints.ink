@startuml
package "Audit record" as Record {
  folder "Signed receipts" as Folder
  Folder --> Pending : review the signed copy
}
Pending -right-> [Records] : forward the approved receipt
@enduml
