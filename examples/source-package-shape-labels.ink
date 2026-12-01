@startuml
skinparam packageStyle rectangle
package "Lending catalog" as Lending <<Folder>> {
  class "Borrowing policy" as Policy
}
package "Inventory audit" as Inventory <<Cloud>> <<Verified>> {
  class "Tool inspection" as Inspection
}
package "Tool register" as Register <<Documented>> {
  class "Catalog entry" as Entry
}
package "Tool register" as Register <<Card>> {
  class "Replacement entry" as Replacement
}
Lending ..> Register : checks loan policy
@enduml
