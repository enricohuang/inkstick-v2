@startuml
package "Manifest archive" as Archive {
  class "Receiving ledger" as Ledger {
    + arrival : Date
  }
}
package "Later archive caption" as Archive {
  class "Later ledger caption" as Ledger {
    + seal : String
  }
}
circle "Dispatch receipt" as Receipt
circle "Later receipt caption" as Receipt
@enduml
