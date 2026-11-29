@startuml
storage "Audit vault" as Vault {
  storage "Delivery records" as Drawer {
    file "Signed receipt" as Receipt
  }
}
package "Dispatch archive" as Archive {
}
Vault -right-> Archive : retain the source records
@enduml
