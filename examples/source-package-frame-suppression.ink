@startuml
skinparam packageStyle storage
package "Lending counter" as Counter {
  class "Loan receipt" as Loan
}
package "Inventory records" as Records <<Folder>> {
  class "Socket wrench" as Wrench
}
Counter ..> Records : Check stock
@enduml
