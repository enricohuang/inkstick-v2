@startuml
skinparam package {
  Style folder
}
package "Lending desk" as Desk {
  class "Loan receipt" as Loan
}
skinparam packageStyle cloud
package "Tool inventory" as Inventory {
  class "Socket wrench" as Wrench
}
Desk ..> Inventory : checks availability
@enduml
